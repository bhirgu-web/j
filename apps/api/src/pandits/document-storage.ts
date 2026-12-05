import { createHash, createHmac } from "node:crypto";

export type UploadConstraints = { contentType: string; contentLength: number; expiresAt: Date };
export type UploadIntent = { url: string; method: "PUT"; headers: Record<string,string>; expiresAt: string };
export type StoredObjectMetadata = { key: string; sizeBytes: number; etag: string | null; versionId: string | null; contentType: string | null };

export interface PrivateObjectStorage {
  createUploadIntent(key: string, constraints: UploadConstraints): Promise<UploadIntent>;
  headObject(key: string): Promise<StoredObjectMetadata | null>;
  openReadStream(key: string): Promise<AsyncIterable<Uint8Array>>;
  deleteObject(key: string): Promise<void>;
}

type R2Options = { accountId?: string; accessKeyId?: string; secretAccessKey?: string; bucketName?: string; endpoint?: string; fetcher?: typeof fetch; now?: () => Date };
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string, encoding?: "hex") => createHmac("sha256", key).update(value).digest(encoding);
function awsEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}
function canonicalQuery(params: URLSearchParams): string {
  return [...params.entries()]
    .map(([key,value]) => [awsEncode(key),awsEncode(value)] as const)
    .sort(([ak,av],[bk,bv]) => ak===bk ? av.localeCompare(bv) : ak.localeCompare(bk))
    .map(([key,value]) => `${key}=${value}`).join("&");
}

/** R2 S3-compatible adapter. It never provisions buckets or enables upload routes. */
export class CloudflareR2StorageAdapter implements PrivateObjectStorage {
  private readonly accountId: string | undefined;
  private readonly accessKeyId: string | undefined;
  private readonly secretAccessKey: string | undefined;
  private readonly bucketName: string | undefined;
  private readonly endpoint: string | undefined;
  private readonly fetcher: typeof fetch;
  private readonly now: () => Date;

  constructor(options: R2Options = {}) {
    this.accountId=options.accountId??process.env.R2_ACCOUNT_ID;
    this.accessKeyId=options.accessKeyId??process.env.R2_ACCESS_KEY_ID;
    this.secretAccessKey=options.secretAccessKey??process.env.R2_SECRET_ACCESS_KEY;
    this.bucketName=options.bucketName??process.env.R2_BUCKET_NAME;
    this.endpoint=options.endpoint??process.env.R2_ENDPOINT??(this.accountId?`https://${this.accountId}.r2.cloudflarestorage.com`:undefined);
    this.fetcher=options.fetcher??fetch;
    this.now=options.now??(()=>new Date());
  }

  async createUploadIntent(key:string,constraints:UploadConstraints):Promise<UploadIntent>{
    this.assertConfigured(); this.validateKey(key);
    if(!Number.isInteger(constraints.contentLength)||constraints.contentLength<1||constraints.contentLength>10*1024*1024) throw new Error("upload_size_out_of_range");
    if(!(constraints.expiresAt instanceof Date)||!Number.isFinite(constraints.expiresAt.getTime())||constraints.expiresAt<=this.now()) throw new Error("upload_intent_expiry_invalid");
    const seconds=Math.floor((constraints.expiresAt.getTime()-this.now().getTime())/1000);
    if(seconds<1||seconds>600) throw new Error("upload_intent_expiry_out_of_range");
    const url=this.objectUrl(key),timestamp=this.timestamp(this.now()),date=timestamp.slice(0,8),scope=`${date}/auto/s3/aws4_request`;
    const params=new URLSearchParams({
      "X-Amz-Algorithm":"AWS4-HMAC-SHA256",
      "X-Amz-Credential":`${this.accessKeyId}/${scope}`,
      "X-Amz-Date":timestamp,"X-Amz-Expires":String(seconds),"X-Amz-SignedHeaders":"content-type;host"
    });
    const signedHeaders="content-type;host";
    const canonicalHeaders=`content-type:${constraints.contentType}\nhost:${url.host}\n`;
    const canonicalRequest=["PUT",url.pathname,canonicalQuery(params),canonicalHeaders,signedHeaders,"UNSIGNED-PAYLOAD"].join("\n");
    const stringToSign=["AWS4-HMAC-SHA256",timestamp,scope,sha256(canonicalRequest)].join("\n");
    params.set("X-Amz-Signature",this.sign(stringToSign,date));
    url.search=canonicalQuery(params);
    return {url:url.toString(),method:"PUT",headers:{"content-type":constraints.contentType},expiresAt:constraints.expiresAt.toISOString()};
  }

  async headObject(key:string):Promise<StoredObjectMetadata|null>{
    const response=await this.signedRequest("HEAD",key);
    if(response.status===404)return null;
    if(!response.ok)throw new Error(`r2_head_failed_${response.status}`);
    const sizeBytes=Number(response.headers.get("content-length"));
    if(!Number.isSafeInteger(sizeBytes)||sizeBytes<0)throw new Error("r2_invalid_content_length");
    return {key,sizeBytes,etag:response.headers.get("etag")?.replace(/^"|"$/g,"")??null,versionId:response.headers.get("x-amz-version-id"),contentType:response.headers.get("content-type")};
  }

  async openReadStream(key:string):Promise<AsyncIterable<Uint8Array>>{
    const response=await this.signedRequest("GET",key);
    if(!response.ok||!response.body)throw new Error(`r2_read_failed_${response.status}`);
    return response.body;
  }

  async deleteObject(key:string):Promise<void>{
    const response=await this.signedRequest("DELETE",key);
    if(!response.ok&&response.status!==404)throw new Error(`r2_delete_failed_${response.status}`);
  }

  private async signedRequest(method:"HEAD"|"GET"|"DELETE",key:string):Promise<Response>{
    this.assertConfigured();this.validateKey(key);
    const url=this.objectUrl(key),timestamp=this.timestamp(this.now()),date=timestamp.slice(0,8),scope=`${date}/auto/s3/aws4_request`,payloadHash="UNSIGNED-PAYLOAD";
    const canonicalHeaders=`host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${timestamp}\n`;
    const signedHeaders="host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest=[method,url.pathname,"",canonicalHeaders,signedHeaders,payloadHash].join("\n");
    const stringToSign=["AWS4-HMAC-SHA256",timestamp,scope,sha256(canonicalRequest)].join("\n");
    const signature=this.sign(stringToSign,date);
    const authorization=`AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return this.fetcher(url,{method,headers:{"x-amz-date":timestamp,"x-amz-content-sha256":payloadHash,authorization},redirect:"error",signal:AbortSignal.timeout(15000)});
  }

  private sign(value:string,date:string):string{
    const dateKey=hmac(`AWS4${this.secretAccessKey}`,date) as Buffer;
    const regionKey=hmac(dateKey,"auto") as Buffer,serviceKey=hmac(regionKey,"s3") as Buffer,signingKey=hmac(serviceKey,"aws4_request") as Buffer;
    return hmac(signingKey,value,"hex") as string;
  }
  private objectUrl(key:string):URL{
    const endpoint=new URL(this.endpoint!),prefix=endpoint.pathname.replace(/\/+$/,""),encodedKey=key.split("/").map(awsEncode).join("/");
    endpoint.pathname=`${prefix}/${awsEncode(this.bucketName!)}/${encodedKey}`;endpoint.search="";endpoint.hash="";return endpoint;
  }
  private timestamp(date:Date):string{return date.toISOString().replace(/[:-]|\.\d{3}/g,"");}
  private validateKey(key:string):void{
    if(!key||key.length>512||key.startsWith("/")||key.includes("\\")||key.split("/").some(p=>!p||p==="."||p==="..")||!/^pandit-documents\/[a-f0-9-]{36}$/.test(key))throw new Error("invalid_storage_key");
  }
  private assertConfigured():void{
    if(!this.accountId||!this.accessKeyId||!this.secretAccessKey||!this.bucketName||!this.endpoint)throw new Error("r2_storage_not_configured");
    const endpoint=new URL(this.endpoint);
    if(endpoint.protocol!=="https:"||endpoint.username||endpoint.password)throw new Error("r2_endpoint_must_be_https_without_embedded_credentials");
  }
}

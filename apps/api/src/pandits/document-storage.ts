import { createHash, createHmac } from "node:crypto";

export type StoredObjectMetadata = { key: string; sizeBytes: number; etag: string | null; versionId: string | null; contentType: string | null; sha256Checksum: string | null };

export interface PrivateObjectStorage {
  isConfigured(): boolean;
  putObject(key: string, body: Uint8Array, contentType: string, checksum: string): Promise<void>;
  headObject(key: string): Promise<StoredObjectMetadata | null>;
  openReadStream(key: string, versionId?: string | null): Promise<AsyncIterable<Uint8Array>>;
  deleteObject(key: string, versionId?: string | null): Promise<void>;
}

type R2Options = { accountId?: string; accessKeyId?: string; secretAccessKey?: string; bucketName?: string; endpoint?: string; fetcher?: typeof fetch; now?: () => Date };
const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string): Buffer => createHmac("sha256", key).update(value).digest();
const hmacHex = (key: Buffer | string, value: string): string => createHmac("sha256", key).update(value).digest("hex");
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

  isConfigured():boolean{
    if(!this.accountId||!this.accessKeyId||!this.secretAccessKey||!this.bucketName||!this.endpoint)return false;
    try {
      const endpoint=new URL(this.endpoint);
      const expectedHost=`${this.accountId}.r2.cloudflarestorage.com`.toLowerCase();
      return endpoint.protocol==="https:" && endpoint.hostname.toLowerCase()===expectedHost &&
        !endpoint.username && !endpoint.password && !endpoint.port &&
        (endpoint.pathname==="" || endpoint.pathname==="/") && !endpoint.search && !endpoint.hash;
    } catch { return false; }
  }

  async putObject(key:string,body:Uint8Array,contentType:string,checksum:string):Promise<void>{
    this.assertConfigured();this.validateKey(key);
    if(body.byteLength<1||body.byteLength>10*1024*1024)throw new Error("upload_size_out_of_range");
    if(!/^[a-f0-9]{64}$/.test(checksum)||sha256(Buffer.from(body))!==checksum)throw new Error("upload_checksum_mismatch");
    const url=this.objectUrl(key),timestamp=this.timestamp(this.now()),date=timestamp.slice(0,8),scope=`${date}/auto/s3/aws4_request`,payloadHash=checksum;
    const canonicalHeaders=`content-length:${body.byteLength}\ncontent-type:${contentType}\nhost:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${timestamp}\nx-amz-meta-sha256:${checksum}\n`;
    const signedHeaders="content-length;content-type;host;x-amz-content-sha256;x-amz-date;x-amz-meta-sha256";
    const canonicalRequest=["PUT",url.pathname,"",canonicalHeaders,signedHeaders,payloadHash].join("\n");
    const stringToSign=["AWS4-HMAC-SHA256",timestamp,scope,sha256(canonicalRequest)].join("\n");
    const signature=this.sign(stringToSign,date);
    const authorization=`AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const response=await this.fetcher(url,{method:"PUT",body:Buffer.from(body),headers:{"content-length":String(body.byteLength),"content-type":contentType,"x-amz-content-sha256":payloadHash,"x-amz-date":timestamp,"x-amz-meta-sha256":checksum,authorization},redirect:"error",signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`r2_put_failed_${response.status}`);
  }

  async headObject(key:string):Promise<StoredObjectMetadata|null>{
    const response=await this.signedRequest("HEAD",key);
    if(response.status===404)return null;
    if(!response.ok)throw new Error(`r2_head_failed_${response.status}`);
    const sizeBytes=Number(response.headers.get("content-length"));
    if(!Number.isSafeInteger(sizeBytes)||sizeBytes<0)throw new Error("r2_invalid_content_length");
    return {key,sizeBytes,etag:response.headers.get("etag")?.replace(/^"|"$/g,"")??null,versionId:response.headers.get("x-amz-version-id"),contentType:response.headers.get("content-type"),sha256Checksum:response.headers.get("x-amz-meta-sha256")};
  }

  async openReadStream(key:string,versionId?:string|null):Promise<AsyncIterable<Uint8Array>>{
    const response=await this.signedRequest("GET",key,versionId);
    if(!response.ok||!response.body)throw new Error(`r2_read_failed_${response.status}`);
    return response.body;
  }

  async deleteObject(key:string,versionId?:string|null):Promise<void>{
    const response=await this.signedRequest("DELETE",key,versionId);
    if(!response.ok&&response.status!==404)throw new Error(`r2_delete_failed_${response.status}`);
  }

  private async signedRequest(method:"HEAD"|"GET"|"DELETE",key:string,versionId?:string|null):Promise<Response>{
    this.assertConfigured();this.validateKey(key);
    const url=this.objectUrl(key);
    if(versionId){if(versionId.length>1024||/[\u0000-\u001f\u007f]/.test(versionId))throw new Error("invalid_object_version");url.searchParams.set("versionId",versionId);}
    const timestamp=this.timestamp(this.now()),date=timestamp.slice(0,8),scope=`${date}/auto/s3/aws4_request`,payloadHash="UNSIGNED-PAYLOAD";
    const query=canonicalQuery(url.searchParams);
    url.search=query?`?${query}`:"";
    const canonicalHeaders=`host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${timestamp}\n`;
    const signedHeaders="host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest=[method,url.pathname,query,canonicalHeaders,signedHeaders,payloadHash].join("\n");
    const stringToSign=["AWS4-HMAC-SHA256",timestamp,scope,sha256(canonicalRequest)].join("\n");
    const signature=this.sign(stringToSign,date);
    const authorization=`AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return this.fetcher(url,{method,headers:{"x-amz-date":timestamp,"x-amz-content-sha256":payloadHash,authorization},redirect:"error",signal:AbortSignal.timeout(15000)});
  }

  private sign(value:string,date:string):string{
    const dateKey=hmac(`AWS4${this.secretAccessKey}`,date) as Buffer;
    const regionKey=hmac(dateKey,"auto") as Buffer,serviceKey=hmac(regionKey,"s3") as Buffer,signingKey=hmac(serviceKey,"aws4_request") as Buffer;
    return hmacHex(signingKey,value);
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
    if(!this.isConfigured())throw new Error("r2_storage_not_configured_or_invalid_endpoint");
  }
}

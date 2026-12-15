export interface LgdImportArguments { paths: string[]; apply: boolean; }
export function parseLgdImportArguments(args:string[],expectedPathCount:number,usage:string):LgdImportArguments {
 const flags=args.filter(a=>a.startsWith("--")),paths=args.filter(a=>!a.startsWith("--"));
 const unknown=flags.filter(f=>f!=="--apply"&&f!=="--dry-run");
 if(new Set(flags).size!==flags.length)throw new Error("Duplicate options are not allowed.");
 if(unknown.length)throw new Error("Unknown option(s): "+unknown.join(", "));
 if(flags.includes("--apply")&&flags.includes("--dry-run"))throw new Error("Choose either --apply or --dry-run, not both.");
 if(paths.length!==expectedPathCount)throw new Error(usage);
 return {paths,apply:flags.includes("--apply")};
}

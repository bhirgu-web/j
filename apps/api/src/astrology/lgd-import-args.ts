export interface LgdImportArguments { paths: string[]; apply: boolean; }

/** Parse the deliberately small, side-effect-free CLI contract shared by LGD importers. */
export function parseLgdImportArguments(args: string[], expectedPathCount: number, usage: string): LgdImportArguments {
  const flags = args.filter((arg) => arg.startsWith("--"));
  const paths = args.filter((arg) => !arg.startsWith("--"));
  const unknownFlags = flags.filter((flag) => flag !== "--apply" && flag !== "--dry-run");
  if (new Set(flags).size !== flags.length) throw new Error("Duplicate options are not allowed.");
  if (unknownFlags.length) throw new Error(`Unknown option(s): ${unknownFlags.join(", ")}`);
  if (flags.includes("--apply") && flags.includes("--dry-run")) throw new Error("Choose either --apply or --dry-run, not both.");
  if (paths.length !== expectedPathCount) throw new Error(usage);
  return { paths, apply: flags.includes("--apply") };
}

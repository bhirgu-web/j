/** Minimal RFC-4180 CSV record parser shared by LGD administrative importers. */
export function parseCsvRecords(contents:string):string[][] {
 const input=contents.replace(/^\uFEFF/,"");const records:string[][]=[];let fields:string[]=[],value="",quoted=false,closed=false;
 const pushField=()=>{fields.push(value);value="";closed=false;};
 const pushRecord=()=>{pushField();if(fields.some(x=>x.length>0))records.push(fields);fields=[];};
 for(let i=0;i<input.length;i++){const c=input[i];
  if(quoted){if(c==='"'&&input[i+1]==='"'){value+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else value+=c;continue;}
  if(closed&&c!==","&&c!=="\r"&&c!=="\n"&&c!==" "&&c!=="\t")throw new Error("Malformed CSV: unexpected character after closing quote.");
  if(c==='"'){if(value.length||closed)throw new Error("Malformed CSV: quote inside unquoted field.");quoted=true;}
  else if(c===",")pushField();else if(c==="\n")pushRecord();else if(c==="\r"){if(input[i+1]==="\n")i++;pushRecord();}else if(!closed)value+=c;
 }
 if(quoted)throw new Error("Malformed CSV: unterminated quoted field.");if(value.length||fields.length)pushRecord();return records;
}

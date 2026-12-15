import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertLgdAdminSingleState, parseLgdAdminUnitCsv, validateLgdAdminHierarchy } from "./lgd-admin-unit-csv";
test("parses district names as district entities, preserving local script",()=>{
 const rows=parseLgdAdminUnitCsv("district_code,district_version,district_name,district_name_local\n86,5,Ajmer,अजमेर","district",{stateCode:"8",stateName:"Rajasthan"});
 assert.equal(rows[0].unitType,"district");assert.equal(rows[0].unitCode,"86");assert.equal(rows[0].unitNameLocal,"अजमेर");assert.equal(rows[0].parentUnitCode,null);
});
test("parses subdistrict rows with district parent identity",()=>{
 const rows=parseLgdAdminUnitCsv("district_code,district_name,subdistrict_code,subdistrict_version,subdistrict_name,subdistrict_name_local\n86,Ajmer,607,2,Ajmer,अजमेर","subdistrict",{stateCode:"8",stateName:"Rajasthan"});
 assert.equal(rows[0].unitType,"subdistrict");assert.equal(rows[0].parentUnitCode,"86");assert.equal(rows[0].unitCode,"607");
});
test("rejects missing columns, missing state context and duplicate identities",()=>{
 assert.throws(()=>parseLgdAdminUnitCsv("district_code,district_name\n1,A","district",{stateCode:"",stateName:""}),/Trusted state context/);
 assert.throws(()=>parseLgdAdminUnitCsv("district_code\n1","district",{stateCode:"8",stateName:"Rajasthan"}),/Missing LGD column/);
 assert.throws(()=>parseLgdAdminUnitCsv("district_code,district_name\n1,Ajmer\n1,Ajmer","district",{stateCode:"8",stateName:"Rajasthan"}),/Duplicate/);
});

test("supports quoted multiline administrative names and rejects malformed quotes",()=>{
 const rows=parseLgdAdminUnitCsv('district_code,district_name\n86,"Ajmer\nRural"',"district",{stateCode:"8",stateName:"Rajasthan"});
 assert.equal(rows[0].unitName,"Ajmer\nRural");
 assert.throws(()=>parseLgdAdminUnitCsv('district_code,district_name\n86,Aj"mer',"district",{stateCode:"8",stateName:"Rajasthan"}),/Malformed CSV/);
});

test("validates district and subdistrict hierarchy across the master extracts",()=>{
 const districts=parseLgdAdminUnitCsv("district_code,district_name\n86,Ajmer\n87,Jaipur","district",{stateCode:"8",stateName:"Rajasthan"});
 const valid=parseLgdAdminUnitCsv("district_code,district_name,subdistrict_code,subdistrict_name\n86,Ajmer,607,Ajmer\n87,Jaipur,608,Amber","subdistrict",{stateCode:"8",stateName:"Rajasthan"});
 assert.doesNotThrow(()=>validateLgdAdminHierarchy(districts,valid));
 const missing=parseLgdAdminUnitCsv("district_code,district_name,subdistrict_code,subdistrict_name\n99,Unknown,609,Unknown","subdistrict",{stateCode:"8",stateName:"Rajasthan"});
 assert.throws(()=>validateLgdAdminHierarchy(districts,missing),/references missing district/);
 const mismatch=parseLgdAdminUnitCsv("district_code,district_name,subdistrict_code,subdistrict_name\n86,Wrong Name,610,Ajmer","subdistrict",{stateCode:"8",stateName:"Rajasthan"});
 assert.throws(()=>validateLgdAdminHierarchy(districts,mismatch),/district name does not match/);
});

test("parses national state-scoped district and subdistrict extracts without fixed state context",()=>{
 const districts=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name\n8,Rajasthan,86,Ajmer\n9,State Two,86,Ajmer","district");
 const subdistricts=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name,subdistrict_code,subdistrict_name\n8,Rajasthan,86,Ajmer,607,Ajmer\n9,State Two,86,Ajmer,607,Ajmer","subdistrict");
 assert.equal(districts.length,2);
 assert.equal(subdistricts.length,2);
 assert.doesNotThrow(()=>validateLgdAdminHierarchy(districts,subdistricts));
});
test("rejects national admin extracts with incomplete or conflicting state identity",()=>{
 assert.throws(()=>parseLgdAdminUnitCsv("state_code,district_code,district_name\n8,86,Ajmer","district"),/both state_code and state_name/);
 const districts=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name\n8,Rajasthan,86,Ajmer","district");
 const wrongState=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name,subdistrict_code,subdistrict_name\n8,Other State,86,Ajmer,607,Ajmer","subdistrict");
 assert.throws(()=>validateLgdAdminHierarchy(districts,wrongState),/state name\/code does not match/);
});

test("pilot guard rejects a multi-state administrative dataset before import",()=>{
 const districts=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name\n8,Rajasthan,86,Ajmer\n9,State Two,86,Other","district");
 assert.throws(()=>assertLgdAdminSingleState(districts,"8","Rajasthan"),/only the configured single state/);
 assert.doesNotThrow(()=>assertLgdAdminSingleState(districts.slice(0,1),"8","Rajasthan"));
});

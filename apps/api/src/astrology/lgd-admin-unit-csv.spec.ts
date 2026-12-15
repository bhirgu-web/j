import test from "node:test";
import assert from "node:assert/strict";
import {parseLgdAdminUnitCsv,validateLgdAdminHierarchy,assertLgdAdminSingleState} from "./lgd-admin-unit-csv";
const districtCsv="district_code,district_name\n101,Jaipur\n102,Jodhpur\n";
const subCsv="district_code,district_name,subdistrict_code,subdistrict_name\n101,Jaipur,1001,Jaipur\n102,Jodhpur,1002,Jodhpur\n";
test("parses Rajasthan district and subdistrict hierarchy",()=>{const d=parseLgdAdminUnitCsv(districtCsv,"district",{stateCode:"8",stateName:"Rajasthan"});const s=parseLgdAdminUnitCsv(subCsv,"subdistrict",{stateCode:"8",stateName:"Rajasthan"});assert.equal(d.length,2);assert.equal(s.length,2);validateLgdAdminHierarchy(d,s);assertLgdAdminSingleState([...d,...s],"8","Rajasthan");});
test("rejects subdistrict with unknown parent district",()=>{const d=parseLgdAdminUnitCsv(districtCsv,"district",{stateCode:"8",stateName:"Rajasthan"});const s=parseLgdAdminUnitCsv("district_code,district_name,subdistrict_code,subdistrict_name\n999,Unknown,1001,Tehsil\n","subdistrict",{stateCode:"8",stateName:"Rajasthan"});assert.throws(()=>validateLgdAdminHierarchy(d,s),/missing district/);});
test("rejects duplicate district identity",()=>{assert.throws(()=>parseLgdAdminUnitCsv("district_code,district_name\n101,Jaipur\n101,Jaipur\n","district",{stateCode:"8",stateName:"Rajasthan"}),/Duplicate LGD admin identity/);});
test("rejects cross-state rows",()=>{const rows=parseLgdAdminUnitCsv("state_code,state_name,district_code,district_name\n9,Other,1,Other\n","district");assert.throws(()=>assertLgdAdminSingleState(rows,"8","Rajasthan"),/configured single state/);});

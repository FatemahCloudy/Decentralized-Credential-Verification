// run `node frontend/test-credential.js`
const C = require("./credential.js");
const base = { name: "Sara Ahmed", studentID: "S-1001", program: "Software Engineering", gradDate: "2026-12-20", gpa: "3.8" };
let fail = 0;
const check = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fail++; };
const h = C.credentialHash(base);
console.log("preview:", C.canonicalString(base)); console.log("hash   :", h);
check(C.credentialHash({ ...base, gpa: "3.80", name: "  Sara Ahmed " }) === h, "'3.8' = '3.80' and surrounding spaces ignored");
check(C.credentialHash({ ...base, gpa: "3.95" }) !== h, "different GPA -> different hash");
check(C.credentialHash({ ...base, studentID: "S-1002" }) !== h, "different student ID -> different hash");
check(C.credentialHash({ ...base, name: "SARA AHMED" }) !== h, "name is case-sensitive (same as the contract helper)");
check(C.credentialHash({ ...base, name: "a|b", program: "c" }) !== C.credentialHash({ ...base, name: "a", program: "b|c" }), "no delimiter collision");
for (const [k, v] of [["gradDate", "20-12-2026"], ["gpa", "5"], ["gpa", ""], ["name", " "]]) {
  let threw = false; try { C.credentialHash({ ...base, [k]: v }); } catch { threw = true; }
  check(threw, `rejects bad ${k} "${v}"`);
}
process.exit(fail ? 1 : 0);

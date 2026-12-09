// credential.js - the hashing/signing module used by institution.html, verifier.html and the tests.

const _eth = typeof window !== "undefined" ? window.ethers : require("ethers");

const INST_CODE = "abbdadfb";

// Normalize the data
function normalize({ name, studentID, program, gradDate, gpa }) {
  const t = (s) => String(s ?? "").trim();
  const d = { name: t(name), studentID: t(studentID), program: t(program), gradDate: t(gradDate) };
  if (!d.name) throw new Error("Student name is required");
  if (!d.studentID) throw new Error("Student ID is required");
  if (!d.program) throw new Error("Program is required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.gradDate)) throw new Error("Date must be in YYYY-MM-DD format");
  const g = Number(t(gpa));
  if (t(gpa) === "" || !Number.isFinite(g) || g < 0 || g > 4) throw new Error("GPA must be a number from 0 to 4");
  return { ...d, gpa: g.toFixed(2) };
}

function fields(data) {
  const c = normalize(data);
  return [INST_CODE, c.name, c.studentID, c.program, c.gradDate, c.gpa];
}

// Human-readable preview only
function canonicalString(data) {
  return fields(data).join(" | ");
}

function credentialHash(data) {
  const v = fields(data);
  return _eth.keccak256(_eth.AbiCoder.defaultAbiCoder().encode(v.map(() => "string"), v));
}

// Sign the 32 raw bytes of the hash (EIP-191 personal_sign, what the contract's ecrecover expects)
async function signCredentialHash(signer, hash) {
  return signer.signMessage(_eth.getBytes(hash));
}

function recoverSigner(hash, signature) {
  return _eth.verifyMessage(_eth.getBytes(hash), signature);
}

const api = { INST_CODE, canonicalString, credentialHash, signCredentialHash, recoverSigner };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else window.CredHash = api;

const ethers = typeof window !== "undefined" ? window.ethers : require("ethers");

const INST_CODE = "abbdadfb";

function normalize({ name, program, gradDate, gpa }) {
  const clean = (s) => String(s).trim().replace(/\s+/g, " ").toLowerCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gradDate)) {
    throw new Error("Date must be in YYYY-MM-DD format");
  }
  const g = Number(gpa);
  if (Number.isNaN(g) || g < 0 || g > 4) throw new Error("GPA must be 0-4");
  return {
    name: clean(name),
    program: clean(program),
    gradDate,
    gpa: g.toFixed(2),
  };
}

// instCode is used as the salt 
function canonicalString(data) {
  const d = normalize(data);
  return [INST_CODE, d.name, d.program, d.gradDate, d.gpa].join("|");
}

function credentialHash(data) {
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalString(data)));
}

// sign the 32 raw bytes of the hash (EIP-191 personal_sign)
async function signCredentialHash(signer, hash) {
  return signer.signMessage(ethers.getBytes(hash));
}

function recoverSigner(hash, signature) {
  return ethers.verifyMessage(ethers.getBytes(hash), signature);
}

const api = { canonicalString, credentialHash, signCredentialHash, recoverSigner };
if (typeof module !== "undefined") module.exports = api;
else window.Credential = api;

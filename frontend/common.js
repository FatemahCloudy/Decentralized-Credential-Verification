// Shared helpers for institution.html and verifier.html
const $ = (id) => document.getElementById(id);
const log = (el, msg) => { $(el).textContent = typeof msg === "string" ? msg : JSON.stringify(msg, (k, v) => typeof v === "bigint" ? v.toString() : v, 2); };

async function loadAbi() {
  const j = await (await fetch("../contracts/abi.json")).json();
  return Array.isArray(j) ? j : j.abi;
}

async function getContract(needSigner) {
  if (!window.ethereum) throw new Error("MetaMask not found (serve the page over http://localhost, not file://)");
  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const net = await provider.getNetwork();
  if (net.chainId !== CONFIG.SEPOLIA_CHAIN_ID) throw new Error("Switch MetaMask to the Sepolia network");
  const abi = await loadAbi();
  const runner = needSigner ? await provider.getSigner() : provider;
  return new ethers.Contract(CONFIG.CONTRACT_ADDRESS, abi, runner);
}

// Convert the human credential ID to whatever type the ABI expects.
function idArg(contract, fnName, idText) {
  const input = contract.interface.getFunction(fnName).inputs[0];
  if (input.type === "bytes32") return ethers.keccak256(ethers.toUtf8Bytes(idText));
  if (input.type.startsWith("uint")) return BigInt(idText);
  return idText; // string
}

// Build issueCredential args by matching parameter names (adjust if your ABI differs).
function issueArgs(contract, { idText, hash, holder, signature }) {
  const fn = contract.interface.getFunction("issueCredential");
  return fn.inputs.map((inp, i) => {
    const n = inp.name.toLowerCase();
    if (n.includes("id") && i === 0) return idArg(contract, "issueCredential", idText);
    if (n.includes("hash")) return hash;
    if (n.includes("holder") || inp.type === "address") return holder;
    if (n.includes("sig")) return signature;
    throw new Error(`Unrecognized parameter "${inp.name}" (${inp.type}) - edit issueArgs() in common.js`);
  });
}

function readData(prefix) {
  return {
    name: $(prefix + "name").value, program: $(prefix + "program").value,
    gradDate: $(prefix + "date").value, gpa: $(prefix + "gpa").value,
  };
}

// Flatten a returned struct/tuple into a plain object when possible.
function toPlain(r) {
  try {
    const x = (r && r.length === 1 && typeof r[0] === "object") ? r[0] : r;
    return x.toObject ? x.toObject() : x;
  } catch { return r; }
}

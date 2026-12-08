// Shared helpers for institution.html and verifier.html
const CONFIG = {
  CONTRACT_ADDRESS: "0x6FFF5e1F814228c0048053821D9C3b38F570383e",
  ABI_URL: "../contracts/abi.json",
  EXPLORER_TX: "https://sepolia.etherscan.io/tx/",
};

let _abi;
async function loadAbi() {
  if (_abi) return _abi;
  const j = await (await fetch(CONFIG.ABI_URL)).json();
  _abi = Array.isArray(j) ? j : j.abi;
  return _abi;
}

async function getContract(needSigner) {
  const abi = await loadAbi();
  if (needSigner || !CONFIG.RPC_URL) {
    if (!window.ethereum) throw new Error("MetaMask not found. Use a browser over http://localhost.");
    const provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    return { contract: new ethers.Contract(CONFIG.CONTRACT_ADDRESS, abi, needSigner ? signer : provider), signer, provider };
  }
  await window.ethereum.request({
  method: "wallet_switchEthereumChain",
  params: [{ chainId: "0xaa36a7" }], // Sepolia = 11155111
  });
  const provider = new ethers.JsonRpcProvider(CONFIG.RPC_URL);
  return { contract: new ethers.Contract(CONFIG.CONTRACT_ADDRESS, abi, provider), provider };
}

// Build call arguments from the ABI parameter names
function buildArgs(contract, fnName, values) {
  const frag = contract.interface.getFunction(fnName);
  return frag.inputs.map((inp) => {
    const n = inp.name.toLowerCase();
    if (n.includes("sig")) return values.signature;
    if (n.includes("hash")) return values.hash;
    if (n.includes("holder") || n.includes("student") || n.includes("owner")) return values.holder;
    if (n.includes("id")) return inp.type === "bytes32" ? ethers.id(values.id) : values.id;
    throw new Error(`Unknown parameter "${inp.name}" in ${fnName}. Map it in buildArgs().`);
  });
}

const show = (x) => JSON.stringify(x, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2);

// Turn a tuple into {name: value} using the ABI output names
function toObject(contract, fnName, result) {
  const outs = contract.interface.getFunction(fnName).outputs;
  if (outs.length === 1 && !outs[0].name) return result;
  const o = {};
  outs.forEach((out, i) => { o[out.name || "out" + i] = Array.isArray(result) || typeof result === "object" ? result[i] : result; });
  return o;
}

function setOut(el, text, cls) { el.className = cls || ""; el.textContent = text; }

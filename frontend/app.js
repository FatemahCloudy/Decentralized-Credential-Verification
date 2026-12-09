// Shared helpers for institution.html and verifier.html
const CONFIG = {
  CONTRACT_ADDRESS: "0x6FFF5e1F814228c0048053821D9C3b38F570383e",
  ABI_URL: "../contracts/abi.json",
  EXPLORER_TX: "https://sepolia.etherscan.io/tx/",
  RPC_URL: "https://ethereum-sepolia-rpc.publicnode.com",
  CHAIN_ID_HEX: "0xaa36a7", // Sepolia = 11155111
  DEPLOY_BLOCK: 12276384,
};

let _abi;
async function loadAbi() {
  if (_abi) return _abi;
  const res = await fetch(CONFIG.ABI_URL);
  if (!res.ok) throw new Error("Cannot load ABI (" + res.status + "). Serve the repository root, e.g. npx serve .");
  const j = await res.json();
  _abi = Array.isArray(j) ? j : j.abi;
  return _abi;
}

// Make MetaMask use Sepolia
async function ensureSepolia() {
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.CHAIN_ID_HEX }] });
  } catch (e) {
    if (e.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId: CONFIG.CHAIN_ID_HEX, chainName: "Sepolia", nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
                  rpcUrls: [CONFIG.RPC_URL], blockExplorerUrls: ["https://sepolia.etherscan.io"] }],
      });
    } else throw e;
  }
}

// needSigner = true  -> MetaMask on Sepolia (issue / revoke / paid verify)
// needSigner = false -> read-only RPC (free verification)
async function getContract(needSigner) {
  const abi = await loadAbi();
  if (needSigner) {
    if (!window.ethereum) throw new Error("MetaMask not found. Open the page over http://localhost, not file://.");
    await ensureSepolia();
    const provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    return { contract: new ethers.Contract(CONFIG.CONTRACT_ADDRESS, abi, signer), signer, provider };
  }
  const provider = new ethers.JsonRpcProvider(CONFIG.RPC_URL, 11155111, { staticNetwork: true, batchMaxCount: 1 });
  return { contract: new ethers.Contract(CONFIG.CONTRACT_ADDRESS, abi, provider), provider };
}

// Build call arguments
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

// Turn a tuple into {name: value} using the ABI names
function toObject(contract, fnName, result) {
  const outs = contract.interface.getFunction(fnName).outputs;
  if (outs.length === 1 && !outs[0].name) return result;
  const o = {};
  outs.forEach((out, i) => { o[out.name || "out" + i] = result[i]; });
  return o;
}

// Shows error message
function errMsg(e) {
  const inner = e?.error?.message || e?.info?.error?.message || e?.info?.responseBody;
  const base = e?.shortMessage || e?.message || String(e);
  return inner && !base.includes(inner) ? base + " (" + inner + ")" : base;
}

function setOut(el, text, cls) { el.className = cls || ""; el.textContent = text; }

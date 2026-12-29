const statusMap = {
  placement: ["None", "Active", "Approved"],
  log: ["None", "Submitted", "Confirmed", "Disputed", "Replaced"],
};

const HARDHAT_CHAIN_ID = "0x7a69";

const ROLES = {
  admin: {
    name: "Account 1 · college admin",
    address: "0xc2ACdaDB247eDfCbab6328b97A7d7c4aFAAC2812",
    next: "Register the placement in step 1.",
  },
  student: {
    name: "Account 2 · student",
    address: "0x2C6D1C5A492FE594F5deD51b63060b5E9FEDFF67",
    next: "Submit the daily log in step 2.",
  },
  supervisor: {
    name: "Account 3 · supervisor",
    address: "0x6E03CC091D73CC59eD9e133FF4e5cad225E22891",
    next: "Confirm the log in step 3.",
  },
  assessor: {
    name: "Account 4 · assessor",
    address: "0x7321aF87B0C8D3F7FfA9bF851766F9f65751BAD5",
    next: "Approve the placement in step 5.",
  },
};

const els = {
  connectBtn: document.getElementById("connectBtn"),
  connectionBadge: document.getElementById("connectionBadge"),
  systemStatus: document.getElementById("systemStatus"),
  walletStatus: document.getElementById("walletStatus"),
  networkStatus: document.getElementById("networkStatus"),
  contractStatus: document.getElementById("contractStatus"),
  banner: document.getElementById("banner"),
  historyView: document.getElementById("historyView"),
  eventList: document.getElementById("eventList"),
  roleHint: document.getElementById("roleHint"),
};

let provider;
let signer;
let contract;
let deployment;

function showBanner(message, kind = "ok") {
  els.banner.hidden = false;
  els.banner.className = `banner ${kind}`;
  els.banner.textContent = message;
}

function setConnected(isConnected) {
  els.connectionBadge.className = `badge ${isConnected ? "connected" : "disconnected"}`;
  els.connectionBadge.textContent = isConnected ? "Connected" : "Not connected";
  els.connectBtn.textContent = isConnected ? "Wallet connected" : "Connect wallet";
}

function short(value) {
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function roleFor(address) {
  const lower = address.toLowerCase();
  return Object.values(ROLES).find((role) => role.address.toLowerCase() === lower);
}

function formatError(error) {
  const message = error.shortMessage || error.message || String(error);
  if (message.includes("unknown custom error") || message.includes("AccessControlUnauthorizedAccount")) {
    return "This wallet is not the college admin. Switch MetaMask to Account 1, then click Connect wallet.";
  }
  if (message.includes("NotAssignedStudent")) {
    return "This wallet is not the assigned student. Switch MetaMask to Account 2, then click Connect wallet.";
  }
  if (message.includes("NotAssignedSupervisor")) {
    return "This wallet is not the assigned supervisor. Switch MetaMask to Account 3, then click Connect wallet.";
  }
  if (message.includes("NotAssignedAssessor")) {
    return "This wallet is not the assigned assessor. Switch MetaMask to Account 4, then click Connect wallet.";
  }
  if (message.includes("insufficient funds") || message.includes("Insufficient funds")) {
    return "This wallet has 0 ETH on Hardhat Local. The local test accounts need to be funded first.";
  }
  if (message.includes("UnconfirmedLogsRemain")) {
    return "The assessor can approve only after every submitted log is confirmed.";
  }
  if (message.includes("DayAlreadyLogged")) {
    return "This day already has a log. Use another day, or replace a disputed log.";
  }
  return message;
}

async function loadDeployment() {
  const response = await fetch("./contract.json");
  if (!response.ok) {
    throw new Error("Deploy the contract first so frontend/contract.json exists.");
  }
  deployment = await response.json();
  els.contractStatus.textContent = `${deployment.address} on chain ${deployment.chainId}`;
  els.systemStatus.textContent = "App and contract file loaded";
}

async function ensureLocalNetwork() {
  const currentChainId = await window.ethereum.request({ method: "eth_chainId" });
  if (currentChainId === HARDHAT_CHAIN_ID) return;

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: HARDHAT_CHAIN_ID }],
    });
  } catch (error) {
    if (error.code !== 4902) throw error;
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: HARDHAT_CHAIN_ID,
          chainName: "Hardhat Local",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: ["http://127.0.0.1:8545"],
        },
      ],
    });
  }
}

async function connectWallet({ requestAccounts = true } = {}) {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed in this browser. Install MetaMask, then refresh this page.");
  }

  await loadDeployment();
  await ensureLocalNetwork();

  provider = new ethers.BrowserProvider(window.ethereum);
  if (requestAccounts) {
    await provider.send("eth_requestAccounts", []);
  } else {
    const accounts = await provider.send("eth_accounts", []);
    if (!accounts.length) {
      throw new Error("Click Connect wallet and approve MetaMask first.");
    }
  }
  signer = await provider.getSigner();
  const network = await provider.getNetwork();
  const address = await signer.getAddress();
  contract = new ethers.Contract(deployment.address, JSON.parse(deployment.abi), signer);

  const balance = await provider.getBalance(address);
  const adminRole = await contract.DEFAULT_ADMIN_ROLE();
  const isAdmin = await contract.hasRole(adminRole, address);
  const role = roleFor(address);

  els.walletStatus.textContent = `${address} · ${ethers.formatEther(balance)} ETH`;
  els.networkStatus.textContent = `Hardhat local (${network.chainId})`;
  els.systemStatus.textContent = role
    ? `Connected as ${role.name}`
    : isAdmin
      ? "Connected as college admin"
      : "Connected";

  if (Number(network.chainId) !== Number(deployment.chainId)) {
    setConnected(false);
    showBanner("Wallet is connected, but it is not on the local Hardhat network (chain 31337).", "error");
    return;
  }

  setConnected(true);
  if (role) {
    els.roleHint.textContent = `Current role: ${role.name}. ${role.next}`;
  } else {
    els.roleHint.textContent = "Current role: this wallet is connected, but it is not one of Accounts 1–4.";
  }

  if (balance === 0n) {
    showBanner("Connected, but this wallet has 0 ETH on Hardhat Local.", "error");
  } else if (role) {
    showBanner(`Connected as ${role.name}. ${role.next}`);
  } else {
    showBanner(`Connected as ${address}. Switch to Account 1, 2, 3 or 4 for the matching step.`);
  }
  await loadEvents();
}

async function sendTx(label, action) {
  if (!contract) {
    throw new Error("Click Connect wallet and approve MetaMask first.");
  }
  showBanner(`${label}: waiting for wallet confirmation…`);
  const tx = await action();
  showBanner(`${label}: submitted ${tx.hash}`);
  const receipt = await tx.wait();
  showBanner(`${label}: confirmed in block ${receipt.blockNumber}. Tx ${tx.hash}`);
  await loadEvents();
  return receipt;
}

async function loadHistory(placementId) {
  const placement = await contract.getPlacement(placementId);
  const logIds = await contract.getPlacementLogIds(placementId);
  const logs = [];
  for (const logId of logIds) {
    const dailyLog = await contract.getLog(logId);
    logs.push({
      id: dailyLog.id.toString(),
      day: dailyLog.day.toString(),
      status: statusMap.log[Number(dailyLog.status)],
      contentHash: dailyLog.contentHash,
      reasonHash: dailyLog.reasonHash,
      replacedBy: dailyLog.replacedBy.toString(),
    });
  }

  els.historyView.textContent = JSON.stringify(
    {
      id: placement.id.toString(),
      status: statusMap.placement[Number(placement.status)],
      student: placement.student,
      supervisor: placement.supervisor,
      assessor: placement.assessor,
      startDay: placement.startDay.toString(),
      endDay: placement.endDay.toString(),
      submittedCount: placement.submittedCount.toString(),
      confirmedCount: placement.confirmedCount.toString(),
      logs,
    },
    null,
    2,
  );
}

async function loadEvents() {
  if (!contract) return;
  const currentBlock = await provider.getBlockNumber();
  const fromBlock = Math.max(currentBlock - 5000, 0);
  const events = await contract.queryFilter("*", fromBlock, "latest");
  els.eventList.innerHTML = events
    .slice(-12)
    .reverse()
    .map((event) => `<li>${event.fragment.name} · tx ${short(event.transactionHash)}</li>`)
    .join("");
}

async function preparePage() {
  try {
    await loadDeployment();
    if (!window.ethereum) {
      els.systemStatus.textContent = "App loaded. MetaMask is missing.";
      showBanner("Install MetaMask, then click Connect wallet.", "error");
      return;
    }
    els.systemStatus.textContent = "App loaded. MetaMask detected.";
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (accounts.length) {
      await connectWallet({ requestAccounts: false });
      return;
    }
    showBanner("Click Connect wallet and approve the MetaMask popup.");
  } catch (error) {
    els.systemStatus.textContent = "App could not load the contract file.";
    showBanner(error.message, "error");
  }
}

els.connectBtn.addEventListener("click", async () => {
  try {
    await connectWallet();
  } catch (error) {
    setConnected(false);
    showBanner(formatError(error), "error");
  }
});

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => window.location.reload());
  window.ethereum.on("chainChanged", () => window.location.reload());
}

document.getElementById("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    await sendTx("Register placement", () =>
      contract.registerPlacement(
        ethers.id(data.get("studentId")),
        data.get("student"),
        data.get("supervisor"),
        data.get("assessor"),
        data.get("startDay"),
        data.get("endDay"),
      ),
    );
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

document.getElementById("submitForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    await sendTx("Submit log", () =>
      contract.submitLog(data.get("placementId"), data.get("day"), ethers.id(data.get("content"))),
    );
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

document.getElementById("reviewForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const action = event.submitter?.dataset.action;
  try {
    if (action === "dispute") {
      await sendTx("Dispute log", () => contract.disputeLog(data.get("logId"), ethers.id(data.get("reason"))));
    } else {
      await sendTx("Confirm log", () => contract.confirmLog(data.get("logId")));
    }
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

document.getElementById("replaceForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    await sendTx("Replace disputed log", () =>
      contract.replaceDisputedLog(data.get("logId"), ethers.id(data.get("content"))),
    );
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

document.getElementById("approveForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    await sendTx("Approve placement", () => contract.approvePlacement(data.get("placementId")));
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

document.getElementById("lookupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    if (!contract) throw new Error("Click Connect wallet and approve MetaMask first.");
    await loadHistory(data.get("placementId"));
    showBanner("Placement history loaded from the contract.");
  } catch (error) {
    showBanner(formatError(error), "error");
  }
});

preparePage();

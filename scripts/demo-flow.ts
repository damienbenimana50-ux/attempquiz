import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.getOrCreate();

async function main() {
  const deployment = JSON.parse(await readFile("frontend/contract.json", "utf8"));
  const [admin, student, supervisor, assessor] = await ethers.getSigners();
  const contract = await ethers.getContractAt("PlacementLog", deployment.address);

  const registerTx = await contract.registerPlacement(
    ethers.id("BTI-2026-0460"),
    student.address,
    supervisor.address,
    assessor.address,
    20270105,
    20270130,
  );
  const registerReceipt = await registerTx.wait();

  const submitTx = await contract
    .connect(student)
    .submitLog(1, 20270105, ethers.id("Installed a LAN switch and labelled the ports."));
  const submitReceipt = await submitTx.wait();

  const confirmTx = await contract.connect(supervisor).confirmLog(1);
  const confirmReceipt = await confirmTx.wait();

  const approveTx = await contract.connect(assessor).approvePlacement(1);
  const approveReceipt = await approveTx.wait();

  const placement = await contract.getPlacement(1);
  const log = await contract.getLog(1);

  console.log("Admin:", admin.address);
  console.log("Student:", student.address);
  console.log("Supervisor:", supervisor.address);
  console.log("Assessor:", assessor.address);
  console.log("Contract:", deployment.address);
  console.log("registerPlacement:", registerReceipt?.hash);
  console.log("submitLog:", submitReceipt?.hash);
  console.log("confirmLog:", confirmReceipt?.hash);
  console.log("approvePlacement:", approveReceipt?.hash);
  console.log("Final placement status:", placement.status.toString());
  console.log("Final log status:", log.status.toString());
}

await main();

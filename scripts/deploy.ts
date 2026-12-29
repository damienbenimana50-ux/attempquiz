import { mkdir, writeFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.getOrCreate();

async function main() {
  const [admin] = await ethers.getSigners();
  const contract = await ethers.deployContract("PlacementLog", [admin.address]);
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const artifact = await ethers.getContractFactory("PlacementLog");
  const deployment = {
    contractName: "PlacementLog",
    address,
    admin: admin.address,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    abi: artifact.interface.formatJson(),
  };

  await mkdir("frontend", { recursive: true });
  await writeFile("frontend/contract.json", JSON.stringify(deployment, null, 2));

  console.log("PlacementLog deployed");
  console.log("Admin:", admin.address);
  console.log("Contract:", address);
  console.log("Wrote frontend/contract.json");
}

await main();

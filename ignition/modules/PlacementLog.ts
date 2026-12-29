import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("PlacementLogModule", (m) => {
  const admin = m.getAccount(0);
  const placementLog = m.contract("PlacementLog", [admin]);
  return { placementLog };
});

import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("PlacementLog", function () {
  async function deployFixture() {
    const [admin, student, supervisor, assessor, stranger] = await ethers.getSigners();
    const contract = await ethers.deployContract("PlacementLog", [admin.address]);
    const studentIdHash = ethers.id("BTI-2026-0460");
    const startDay = 20270105;
    const endDay = 20270130;

    await contract.registerPlacement(
      studentIdHash,
      student.address,
      supervisor.address,
      assessor.address,
      startDay,
      endDay,
    );

    return {
      contract,
      admin,
      student,
      supervisor,
      assessor,
      stranger,
      studentIdHash,
      startDay,
      endDay,
      placementId: 1n,
    };
  }

  it("registers a placement and emits PlacementRegistered", async function () {
    const { contract, student, supervisor, assessor, studentIdHash, startDay, endDay } =
      await deployFixture();

    const placement = await contract.getPlacement(1);
    expect(placement.student).to.equal(student.address);
    expect(placement.supervisor).to.equal(supervisor.address);
    expect(placement.assessor).to.equal(assessor.address);
    expect(placement.studentIdHash).to.equal(studentIdHash);
    expect(placement.startDay).to.equal(startDay);
    expect(placement.endDay).to.equal(endDay);
    expect(placement.status).to.equal(1n);
  });

  it("rejects a second registration from a non-admin", async function () {
    const { contract, stranger, student, supervisor, assessor, studentIdHash } =
      await deployFixture();

    await expect(
      contract
        .connect(stranger)
        .registerPlacement(
          studentIdHash,
          student.address,
          supervisor.address,
          assessor.address,
          20270105,
          20270130,
        ),
    ).to.be.revert(ethers);
  });

  it("lets the student submit a log and the supervisor confirm it", async function () {
    const { contract, student, supervisor } = await deployFixture();
    const contentHash = ethers.id("Installed a LAN switch and labelled the ports.");

    await expect(contract.connect(student).submitLog(1, 20270105, contentHash))
      .to.emit(contract, "LogSubmitted")
      .withArgs(1n, 1n, 20270105, contentHash);

    await expect(contract.connect(supervisor).confirmLog(1))
      .to.emit(contract, "LogConfirmed")
      .withArgs(1n, 1n);

    const dailyLog = await contract.getLog(1);
    expect(dailyLog.status).to.equal(2n);
  });

  it("rejects a log submitted by someone who is not the assigned student", async function () {
    const { contract, stranger } = await deployFixture();

    await expect(
      contract.connect(stranger).submitLog(1, 20270105, ethers.id("fake entry")),
    ).to.be.revertedWithCustomError(contract, "NotAssignedStudent");
  });

  it("keeps a disputed log visible and accepts a replacement", async function () {
    const { contract, student, supervisor } = await deployFixture();
    const firstHash = ethers.id("Wrong hours recorded");
    const reasonHash = ethers.id("Hours do not match the workshop register");
    const replacementHash = ethers.id("Corrected: 6 hours on network cabling");

    await contract.connect(student).submitLog(1, 20270106, firstHash);
    await contract.connect(supervisor).disputeLog(1, reasonHash);

    const disputed = await contract.getLog(1);
    expect(disputed.status).to.equal(3n);
    expect(disputed.reasonHash).to.equal(reasonHash);

    await contract.connect(student).replaceDisputedLog(1, replacementHash);

    const replaced = await contract.getLog(1);
    const replacement = await contract.getLog(2);
    expect(replaced.status).to.equal(4n);
    expect(replaced.replacedBy).to.equal(2n);
    expect(replacement.status).to.equal(1n);
    expect(replacement.contentHash).to.equal(replacementHash);
  });

  it("lets the assessor approve only after every current log is confirmed", async function () {
    const { contract, student, supervisor, assessor } = await deployFixture();

    await contract.connect(student).submitLog(1, 20270105, ethers.id("Day 1"));
    await expect(contract.connect(assessor).approvePlacement(1)).to.be.revertedWithCustomError(
      contract,
      "UnconfirmedLogsRemain",
    );

    await contract.connect(supervisor).confirmLog(1);
    await expect(contract.connect(assessor).approvePlacement(1))
      .to.emit(contract, "PlacementApproved")
      .withArgs(1n, assessor.address);

    const placement = await contract.getPlacement(1);
    expect(placement.status).to.equal(2n);
  });

  it("blocks new logs after the placement is approved", async function () {
    const { contract, student, supervisor, assessor } = await deployFixture();

    await contract.connect(student).submitLog(1, 20270105, ethers.id("Day 1"));
    await contract.connect(supervisor).confirmLog(1);
    await contract.connect(assessor).approvePlacement(1);

    await expect(
      contract.connect(student).submitLog(1, 20270106, ethers.id("Day 2")),
    ).to.be.revertedWithCustomError(contract, "PlacementNotActive");
  });
});

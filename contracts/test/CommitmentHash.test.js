const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CommitmentHashVerifier (Solidity parity)", function () {
  it("Matches ethers.solidityPackedKeccak256 byte-for-byte across precision & edge cases", async function () {
    const [, bidder] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("CommitmentHashVerifier");
    const verifier = await Factory.deploy();
    await verifier.waitForDeployment();

    const cases = [
      { bid: 0n, secret: "zero-bid-secret" },
      { bid: ethers.parseEther("2.4"), secret: "trustbid-secret" },
      { bid: 123456789012345678901234567890n, secret: "alpha-beta-γ-42" },
      { bid: 1000000000000000001n, secret: "one-wei-precision" },
      { bid: ethers.MaxUint256, secret: "max-uint" },
    ];

    for (const { bid, secret } of cases) {
      const solidityHash = await verifier.computeCommitment(bid, secret, bidder.address);
      const clientHash = ethers.solidityPackedKeccak256(
        ["uint256", "string", "address"],
        [bid, secret, bidder.address]
      );
      expect(solidityHash).to.equal(clientHash);
    }
  });
});

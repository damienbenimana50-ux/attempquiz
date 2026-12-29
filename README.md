# PlacementLog

TVET industrial attachment logbook DApp for the ITLBT801 practical exam.

A student on attachment, the company supervisor and the college assessor keep one shared history of daily logs. Names and phone numbers stay off-chain. The contract stores hashes, wallet addresses and status.

Public repository: https://github.com/damienbenimana50-ux/attempquiz

## Problem

Paper logbooks can be changed after the fact. The college cannot easily prove which entries the supervisor confirmed, and a disputed day can disappear if someone overwrites the page.

## Roles

- College admin: registers a placement and assigns the three wallets.
- Student: submits a daily log and replaces a disputed log.
- Supervisor: confirms or disputes a submitted log.
- Assessor: approves the placement after every current log is confirmed.

## What stays off-chain

Student name, phone number, company name and the full log text. The chain stores `studentIdHash` and `contentHash`.

## Run locally

```bash
npm install
npx hardhat compile
npx hardhat test mocha
npx hardhat node
```

In a second terminal:

```bash
npx hardhat run scripts/deploy.ts --network localhost
npx --yes serve frontend -l 5173
```

Open http://localhost:5173, connect MetaMask to `http://127.0.0.1:8545` (chain ID 31337), and import local test accounts only on this local network.

Suggested MetaMask demo accounts used in the local exam run:

- Account 1 college admin: `0xc2ACdaDB247eDfCbab6328b97A7d7c4aFAAC2812`
- Account 2 student: `0x2C6D1C5A492FE594F5deD51b63060b5E9FEDFF67`
- Account 3 supervisor: `0x6E03CC091D73CC59eD9e133FF4e5cad225E22891`
- Account 4 assessor: `0x7321aF87B0C8D3F7FfA9bF851766F9f65751BAD5`

The deployer Hardhat account `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` must grant `DEFAULT_ADMIN_ROLE` to the MetaMask admin before registration.

## Demo flow

1. Admin registers placement 1.
2. Student submits a log for day `20270105`.
3. Supervisor confirms it.
4. Assessor approves placement 1.
5. Load the placement history and copy the transaction hashes for the exam answers.

## Exam note

This repository contains the DApp source. Moodle essay answers are submitted in the quiz, not in this repository. The quiz allows one attempt and closes on 7 January 2027 at 11:04 AM.

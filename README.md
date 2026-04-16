# Stellar Token Leaderboard (Soroban) · Portfolio Project

Track and display token holders in real-time on **Stellar Testnet**.

## Includes

- Multi-wallet integration via `@creit.tech/stellar-wallets-kit`
- Soroban contract with holder balances + total supply
- Leaderboard UI sorted by highest balance
- Transaction status (`pending / success / failed`)
- Real-time-ish refresh and recent contract event list

## Setup

```bash
cd stellar-token-leaderboard
cp .env.example .env.local
npm install
npm run dev
```

Set env vars in `.env.local`:

```env
VITE_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
VITE_CONTRACT_ID=C...your_deployed_contract_id...
```

## Deploy Contract (Testnet)

### 1) Install prerequisites

```bash
brew install stellar-cli
rustup target add wasm32v1-none
rustup target add wasm32-unknown-unknown
```

### 2) Build contract

```bash
cd contract
stellar contract build
```

### 3) Create/fund identity

```bash
stellar keys generate deployer --network testnet --fund
```

### 4) Deploy

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/token_leaderboard_contract.wasm \
  --source-account deployer \
  --network testnet
```

Copy returned contract id (`C...`) into `VITE_CONTRACT_ID`.

### 5) Initialize token metadata

```bash
stellar contract invoke \
  --id YOUR_CONTRACT_ID \
  --source-account deployer \
  --network testnet \
  -- \
  init \
  --admin GYOUR_PUBLIC_KEY \
  --token_name "Portfolio Token" \
  --token_symbol "PORT"
```

## Test

1. Connect wallet.
2. Distribute tokens to recipient addresses.
3. Check tx status and explorer hash.
4. Confirm leaderboard updates and remains sorted.

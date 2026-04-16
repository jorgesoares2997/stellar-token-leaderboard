import {
  Address,
  Contract,
  Networks,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { CONTRACT_ID, SOROBAN_RPC_URL } from "./config";
import { WalletAppError, signXdr } from "./wallet";

const server = new rpc.Server(SOROBAN_RPC_URL);
const EVENT_LEDGER_WINDOW = 5000;

export type TxState = "idle" | "pending" | "success" | "failed";

export type Holder = { address: string; balance: number };

export type LeaderboardState = {
  tokenName: string;
  tokenSymbol: string;
  totalSupply: number;
  holders: Holder[];
};

function requireContractId() {
  if (!CONTRACT_ID) throw new Error("Missing VITE_CONTRACT_ID.");
}

export async function readLeaderboard(sourcePublicKey: string): Promise<LeaderboardState> {
  requireContractId();
  const contract = new Contract(CONTRACT_ID);
  const source = await server.getAccount(sourcePublicKey);

  const tx = new TransactionBuilder(source, {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call("get_leaderboard"))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);

  const value = sim.result?.retval ? scValToNative(sim.result.retval) : null;
  if (!value || typeof value !== "object") {
    return { tokenName: "Uninitialized", tokenSymbol: "TKN", totalSupply: 0, holders: [] };
  }
  const obj = value as any;
  const holders = Array.isArray(obj.holders)
    ? obj.holders.map((h: any) => ({
        address: String(h.address ?? h.owner ?? ""),
        balance: Number(h.balance ?? 0),
      }))
    : [];

  return {
    tokenName: String(obj.token_name ?? obj.tokenName ?? "Token"),
    tokenSymbol: String(obj.token_symbol ?? obj.tokenSymbol ?? "TKN"),
    totalSupply: Number(obj.total_supply ?? obj.totalSupply ?? 0),
    holders,
  };
}

export async function distribute(publicKey: string, recipient: string, amount: number) {
  requireContractId();
  const contract = new Contract(CONTRACT_ID);
  const source = await server.getAccount(publicKey);
  const tx = new TransactionBuilder(source, {
    fee: "300000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      contract.call(
        "distribute",
        new Address(publicKey).toScVal(),
        new Address(recipient).toScVal(),
        nativeToScVal(amount, { type: "i128" })
      )
    )
    .setTimeout(180)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    const err = String(sim.error ?? "Simulation failed");
    if (/insufficient|balance/i.test(err)) {
      throw new WalletAppError("INSUFFICIENT_BALANCE", "Insufficient balance to distribute.");
    }
    throw new Error(err);
  }

  const prepared = rpc.assembleTransaction(tx, sim).build();
  const signed = await signXdr(prepared.toXDR(), Networks.TESTNET);
  const txSigned = TransactionBuilder.fromXDR(signed.signedTxXdr, Networks.TESTNET) as Transaction;
  const sendResp = await server.sendTransaction(txSigned);
  return sendResp.hash;
}

export async function waitForTx(hash: string) {
  for (let i = 0; i < 20; i += 1) {
    const tx = await server.getTransaction(hash);
    if (tx.status === rpc.Api.GetTransactionStatus.SUCCESS) return tx;
    if (tx.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error(`Transaction failed: ${tx.resultXdr}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("Transaction confirmation timeout");
}

export function contractIdToString(contractId: unknown): string {
  if (contractId == null) return "";
  return String(contractId);
}

export async function getRecentEvents(): Promise<any[]> {
  requireContractId();
  const { sequence: latest } = await server.getLatestLedger();
  const startLedger = Math.max(1, latest - EVENT_LEDGER_WINDOW);
  const events = await server.getEvents({
    startLedger,
    endLedger: latest,
    filters: [{ type: "contract", contractIds: [CONTRACT_ID] }],
    limit: 10,
  });
  return events.events ?? [];
}

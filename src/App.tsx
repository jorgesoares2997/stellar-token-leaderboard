import { useEffect, useMemo, useState } from "react";
import { CONTRACT_ID } from "./lib/config";
import type { Holder, LeaderboardState, TxState } from "./lib/contract";
import { contractIdToString, distribute, getRecentEvents, readLeaderboard, waitForTx } from "./lib/contract";
import { WalletAppError, connectWallet } from "./lib/wallet";

type Status = { state: TxState; message: string; hash?: string };

const initial: LeaderboardState = {
  tokenName: "Uninitialized Token",
  tokenSymbol: "TKN",
  totalSupply: 0,
  holders: [],
};

export default function App() {
  const [wallet, setWallet] = useState("");
  const [walletError, setWalletError] = useState("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardState>(initial);
  const [events, setEvents] = useState<string[]>([]);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("100");
  const [status, setStatus] = useState<Status>({ state: "idle", message: "Ready" });

  const topHolders: Holder[] = useMemo(
    () => [...leaderboard.holders].sort((a, b) => b.balance - a.balance).slice(0, 10),
    [leaderboard.holders]
  );

  const syncData = async (pk: string) => {
    const [data, eventData] = await Promise.all([readLeaderboard(pk), getRecentEvents()]);
    setLeaderboard(data);
    setEvents(
      eventData
        .slice(-8)
        .reverse()
        .map((e: any) => `${e.ledger ?? "?"}: ${e.type ?? ""} ${contractIdToString(e.contractId).slice(0, 12)}`)
    );
  };

  const onConnect = async () => {
    setWalletError("");
    try {
      const pk = await connectWallet();
      setWallet(pk);
      await syncData(pk);
    } catch (error: any) {
      const walletErr = error as WalletAppError;
      setWalletError(`${walletErr.code}: ${walletErr.message}`);
      setStatus({ state: "failed", message: walletErr.message || "Wallet connection failed." });
    }
  };

  const onDistribute = async () => {
    if (!wallet) {
      setStatus({ state: "failed", message: "Connect wallet first." });
      return;
    }
    if (!recipient.startsWith("G")) {
      setStatus({ state: "failed", message: "Recipient must be a valid Stellar public key (G...)." });
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setStatus({ state: "failed", message: "Amount must be a positive number." });
      return;
    }

    try {
      setStatus({ state: "pending", message: "Submitting distribution transaction..." });
      const hash = await distribute(wallet, recipient, parsedAmount);
      setStatus({ state: "pending", message: "Waiting for confirmation...", hash });
      await waitForTx(hash);
      setStatus({ state: "success", message: "Distribution confirmed on testnet.", hash });
      await syncData(wallet);
    } catch (error: any) {
      setStatus({ state: "failed", message: String(error?.message ?? "Transaction failed") });
    }
  };

  useEffect(() => {
    if (!wallet) return;
    const id = setInterval(() => {
      syncData(wallet).catch(() => undefined);
    }, 8000);
    return () => clearInterval(id);
  }, [wallet]);

  return (
    <main className="container">
      <header className="card hero">
        <span className="badge">Token Leaderboard · Soroban · Testnet</span>
        <h1>{leaderboard.tokenName}</h1>
        <p className="sub">Track and display token holders in real-time.</p>
        <p className="mono break">Symbol: {leaderboard.tokenSymbol} · Total Supply: {leaderboard.totalSupply}</p>
        <p className="mono break">Contract: {CONTRACT_ID || "Set VITE_CONTRACT_ID in .env.local"}</p>
      </header>

      <section className="grid">
        <article className="card">
          <h2>Wallet</h2>
          <button onClick={onConnect}>{wallet ? "Connected" : "Connect Wallet"}</button>
          <p className="mono break">{wallet || "Not connected"}</p>
          {walletError && <p className="error">{walletError}</p>}
        </article>

        <article className="card">
          <h2>Distribute Tokens</h2>
          <div className="option">
            <label className="label mono">Recipient (G...)</label>
            <input className="input" value={recipient} onChange={(e) => setRecipient(e.target.value)} />
          </div>
          <div className="option">
            <label className="label mono">Amount</label>
            <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <button disabled={!wallet || status.state === "pending"} onClick={onDistribute}>
            Distribute
          </button>
        </article>

        <article className="card">
          <h2>Transaction Status</h2>
          <p>
            State: <strong>{status.state}</strong>
          </p>
          <p>{status.message}</p>
          {status.hash && (
            <a href={`https://stellar.expert/explorer/testnet/tx/${status.hash}`} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
        </article>
      </section>

      <section className="card">
        <h2>Top Holders</h2>
        {topHolders.length === 0 ? (
          <p className="mono">No holders yet (or contract uninitialized).</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Address</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {topHolders.map((h, i) => (
                <tr key={`${h.address}-${i}`}>
                  <td>{i + 1}</td>
                  <td className="mono break">{h.address}</td>
                  <td>{h.balance.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2>Recent Contract Events</h2>
        <ul className="mono">
          {events.length ? events.map((e) => <li key={e}>{e}</li>) : <li>No events yet.</li>}
        </ul>
      </section>
    </main>
  );
}

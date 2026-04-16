#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, String, Vec};

#[derive(Clone)]
#[contracttype]
pub struct Holder {
    pub address: Address,
    pub balance: i128,
}

#[derive(Clone)]
#[contracttype]
pub struct Leaderboard {
    pub token_name: String,
    pub token_symbol: String,
    pub total_supply: i128,
    pub holders: Vec<Holder>,
}

#[derive(Clone)]
#[contracttype]
pub enum DataKey {
    Admin,
    Leaderboard,
}

const DIST_EVENT: soroban_sdk::Symbol = symbol_short!("distrib");

#[contract]
pub struct TokenLeaderboardContract;

#[contractimpl]
impl TokenLeaderboardContract {
    pub fn init(env: Env, admin: Address, token_name: String, token_symbol: String) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("already initialized");
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(
            &DataKey::Leaderboard,
            &Leaderboard {
                token_name,
                token_symbol,
                total_supply: 0,
                holders: Vec::new(&env),
            },
        );
    }

    pub fn distribute(env: Env, admin: Address, recipient: Address, amount: i128) {
        admin.require_auth();
        if amount <= 0 {
            panic!("amount must be positive");
        }
        let stored_admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .expect("not initialized");
        if stored_admin != admin {
            panic!("only admin can distribute");
        }

        let mut board: Leaderboard = env
            .storage()
            .instance()
            .get(&DataKey::Leaderboard)
            .expect("not initialized");

        board.total_supply += amount;
        let mut found = false;
        let mut i: u32 = 0;
        while i < board.holders.len() {
            let mut h = board.holders.get(i).unwrap();
            if h.address == recipient {
                h.balance += amount;
                board.holders.set(i, h);
                found = true;
                break;
            }
            i += 1;
        }
        if !found {
            board.holders.push_back(Holder {
                address: recipient.clone(),
                balance: amount,
            });
        }
        env.storage().instance().set(&DataKey::Leaderboard, &board);
        env.events().publish((DIST_EVENT, recipient), amount);
    }

    pub fn get_leaderboard(env: Env) -> Leaderboard {
        env.storage()
            .instance()
            .get(&DataKey::Leaderboard)
            .expect("not initialized")
    }
}

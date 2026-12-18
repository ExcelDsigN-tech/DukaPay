#![no_main]

use arbitrary::Arbitrary;
use lending_pool::{LendingPool, LendingPoolClient};
use libfuzzer_sys::fuzz_target;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::token::{Client as TokenClient, StellarAssetClient};
use soroban_sdk::{Address, Env};

const N_USERS: usize = 8;

#[derive(Arbitrary, Debug)]
enum FuzzAction {
    Deposit { user_id: u8, amount: i128 },
    Withdraw { user_id: u8, amount: i128 },
    GetDeposit { user_id: u8 },
    MultipleOperations { operations: Vec<Operation> },
}

fn user_of(users: &[Address], idx: u8) -> Address {
    users[(idx as usize) % N_USERS].clone()
}

#[derive(Arbitrary, Debug)]
struct Operation {
    user_id: u8,
    amount: i128,
    is_deposit: bool,
}

fn setup_token_contract<'a>(
    env: &Env,
    admin: &Address,
) -> (Address, StellarAssetClient<'a>, TokenClient<'a>) {
    let contract_id = env.register_stellar_asset_contract_v2(admin.clone());
    let stellar_asset_client = StellarAssetClient::new(env, &contract_id.address());
    let token_client = TokenClient::new(env, &contract_id.address());
    (contract_id.address(), stellar_asset_client, token_client)
}

fuzz_target!(|data: FuzzAction| {
    let env = Env::default();
    env.mock_all_auths();

    // 1. Setup mock asset
    let token_admin = Address::generate(&env);
    let (token_id, stellar_asset_client, token_client) = setup_token_contract(&env, &token_admin);

    // 2. Setup LendingPool
    let pool_admin = Address::generate(&env);
    let pool_id = env.register(LendingPool, (&pool_admin,));
    let pool_client = LendingPoolClient::new(&env, &pool_id);
    // Disable the default 1,440-ledger withdrawal cooldown so withdrawals can succeed in fuzz runs.
    pool_client.set_withdrawal_cooldown(&0);

    // A stable pool of users so separate operations in one run hit the same accounts.
    let users: std::vec::Vec<Address> = (0..N_USERS).map(|_| Address::generate(&env)).collect();

    match data {
        FuzzAction::Deposit { user_id, amount } => {
            let user = user_of(&users, user_id);

            // Skip invalid amounts
            if amount <= 0 {
                return;
            }

            // Mint tokens to user. Setup only: skip amounts the token contract
            // itself refuses to mint.
            if stellar_asset_client.try_mint(&user, &amount).is_err() {
                return;
            }

            let result = pool_client.try_deposit(&user, &token_id, &amount, &0);

            if result.is_ok() {
                // Verify invariant: deposit should increase user balance
                let balance = pool_client.get_deposit(&user, &token_id);
                assert!(balance >= 0, "Balance should never be negative");
                assert_eq!(balance, amount, "Balance should match deposited amount");

                // Verify pool token balance
                assert_eq!(
                    token_client.balance(&pool_id),
                    amount,
                    "Pool token balance should match deposit"
                );
            }
        }

        FuzzAction::Withdraw { user_id, amount } => {
            let user = user_of(&users, user_id);

            // Skip invalid amounts
            if amount <= 0 {
                return;
            }

            // First deposit some amount to allow withdrawal
            let deposit_amount = match amount.checked_mul(2) {
                Some(v) => v,
                None => return,
            };
            // Setup only: skip amounts the token contract itself refuses to mint.
            if stellar_asset_client
                .try_mint(&user, &deposit_amount)
                .is_err()
            {
                return;
            }
            if pool_client
                .try_deposit(&user, &token_id, &deposit_amount, &0)
                .is_err()
            {
                return;
            }

            let shares_before = pool_client.get_shares(&user, &token_id);
            let balance_before = pool_client.get_deposit(&user, &token_id);
            let pool_balance_before = token_client.balance(&pool_id);
            let result = pool_client.try_withdraw(&user, &token_id, &amount, &0);

            if result.is_ok() {
                let shares_after = pool_client.get_shares(&user, &token_id);
                let balance_after = pool_client.get_deposit(&user, &token_id);
                let pool_balance_after = token_client.balance(&pool_id);

                // Verify invariant: shares decrease by the exact withdrawn share count
                assert_eq!(
                    shares_before - amount,
                    shares_after,
                    "Shares should decrease by withdrawn share amount"
                );
                assert!(balance_after >= 0, "Balance should never be negative");
                assert!(
                    balance_after <= balance_before,
                    "Deposit balance should not increase on withdrawal"
                );

                // Verify pool token balance matches remaining deposit value
                assert!(
                    pool_balance_after < pool_balance_before,
                    "Pool token balance should decrease after withdrawal"
                );
                assert_eq!(
                    pool_balance_after, balance_after,
                    "Pool token balance mismatch after withdrawal"
                );
            }
        }

        FuzzAction::GetDeposit { user_id } => {
            let user = user_of(&users, user_id);
            let balance = pool_client.get_deposit(&user, &token_id);

            // Verify invariant: balance should never be negative
            assert!(balance >= 0, "Balance should never be negative");
        }

        FuzzAction::MultipleOperations { operations } => {
            let mut total_expected_deposits = 0i128;

            for op in operations {
                let user_addr = user_of(&users, op.user_id);

                if op.is_deposit {
                    if op.amount <= 0 {
                        continue;
                    }

                    // Setup only: skip amounts the token contract itself refuses to mint.
                    if stellar_asset_client
                        .try_mint(&user_addr, &op.amount)
                        .is_err()
                    {
                        continue;
                    }
                    let result = pool_client.try_deposit(&user_addr, &token_id, &op.amount, &0);
                    if result.is_ok() {
                        total_expected_deposits += op.amount;
                    }
                } else {
                    if op.amount <= 0 {
                        continue;
                    }

                    // Attempt withdrawal (op.amount is shares)
                    let pool_before = token_client.balance(&pool_id);
                    let result = pool_client.try_withdraw(&user_addr, &token_id, &op.amount, &0);
                    if result.is_ok() {
                        let withdrawn_assets = pool_before - token_client.balance(&pool_id);
                        assert!(
                            withdrawn_assets >= 0,
                            "Pool token balance must not increase on withdrawal"
                        );
                        total_expected_deposits -= withdrawn_assets;
                    } else {
                        // Failed withdrawals must not alter the pool token balance
                        assert_eq!(
                            token_client.balance(&pool_id),
                            pool_before,
                            "Failed withdrawal must not change pool token balance"
                        );
                    }
                }
            }

            // Verify invariant: total deposits match pool token balance
            assert_eq!(
                token_client.balance(&pool_id),
                total_expected_deposits,
                "Total deposits should match pool token balance"
            );

            // Verify all individual balances are non-negative
            for user_addr in &users {
                assert!(
                    pool_client.get_deposit(user_addr, &token_id) >= 0,
                    "Individual balance should never be negative"
                );
            }
        }
    }
});

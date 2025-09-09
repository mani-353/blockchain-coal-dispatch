use anchor_lang::prelude::*;
use anchor_lang::solana_program::clock::Clock;
use anchor_lang::solana_program::program::invoke;
use anchor_lang::solana_program::program::invoke_signed;
use anchor_lang::solana_program::system_instruction;

declare_id!("HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX");

#[program]
pub mod coal_dispatch_combined {
    use super::*;

    pub fn initialize_company(ctx: Context<InitializeCompany>) -> Result<()> {
        let profile = &mut ctx.accounts.profile;
        profile.authority = ctx.accounts.authority.key();
        profile.total_dispatches = 0;
        profile.pending_dispatches = 0;
        profile.in_transit_dispatches = 0;
        profile.delivered_dispatches = 0;
        profile.total_revenue = 0;
        profile.total_load = 0;
        profile.dispatch_ids = vec![];
        profile.notifications = vec![];
        Ok(())
    }

    pub fn initialize_dispatch(
        ctx: Context<InitializeDispatch>,
        total_load_tons: u32,
        cost_per_ton: u64,
        driver_name: String,
        vehicle_number: String,
        material: String,
        destination_lat: f64,
        destination_lng: f64,
        source_lat: f64,
        source_lng: f64,
    ) -> Result<()> {
        let dispatch = &mut ctx.accounts.dispatch;
        let counter = &mut ctx.accounts.counter;
        let sender_profile = &mut ctx.accounts.sender_profile;
        let receiver_profile = &mut ctx.accounts.receiver_profile;
        let registry = &mut ctx.accounts.registry;

        dispatch.id = counter.count;
        dispatch.sender = ctx.accounts.sender.key();
        dispatch.receiver = ctx.accounts.receiver.key();
        dispatch.total_load_tons = total_load_tons;
        dispatch.cost_per_ton = cost_per_ton;
        dispatch.total_cost = total_load_tons as u64 * cost_per_ton;
        dispatch.gps_confirmed = false;
        dispatch.load_validated = false;
        dispatch.is_payment_released = false;
        dispatch.created_at = Clock::get()?.unix_timestamp;
        dispatch.driver_name = driver_name;
        dispatch.vehicle_number = vehicle_number;
        dispatch.material = material;
        dispatch.destination_lat = destination_lat;
        dispatch.destination_lng = destination_lng;
        dispatch.source_lat = source_lat;
        dispatch.source_lng = source_lng;
        dispatch.status = DispatchStatus::Pending;

        sender_profile.total_dispatches += 1;
        sender_profile.pending_dispatches += 1;
        sender_profile.total_load += total_load_tons as u64;
        sender_profile.total_revenue += dispatch.total_cost;
        sender_profile.dispatch_ids.push(counter.count);

        receiver_profile.notifications.push(DispatchNotification {
            dispatch_id: counter.count,
            sender: ctx.accounts.sender.key(),
            message: "New Dispatch Created".to_string(),
            timestamp: Clock::get()?.unix_timestamp,
        });

        registry.all_dispatch_ids.push(counter.count);
        // Add dispatch to vehicle account
        // Add dispatch to vehicle account
        let vehicle_account = &mut ctx.accounts.vehicle_account;
        vehicle_account.dispatch_ids.push(counter.count);
        counter.count += 1;

        Ok(())
    }

    pub fn lock_payment(ctx: Context<LockPayment>) -> Result<()> {
        let dispatch = &mut ctx.accounts.dispatch;
        require!(
            ctx.accounts.receiver.lamports() >= dispatch.total_cost,
            CustomError::InsufficientFunds
        );
        invoke(
            &system_instruction::transfer(
                ctx.accounts.receiver.key,
                ctx.accounts.escrow.key,
                dispatch.total_cost,
            ),
            &[
                ctx.accounts.receiver.to_account_info(),
                ctx.accounts.escrow.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ],
        )?;

        dispatch.status = DispatchStatus::InTransit;
        let profile = &mut ctx.accounts.sender_profile;
        profile.pending_dispatches -= 1;
        profile.in_transit_dispatches += 1;
        let receiver_profile = &mut ctx.accounts.receiver_profile;
        receiver_profile.notifications.push(DispatchNotification {
            dispatch_id: dispatch.id,
            sender: dispatch.sender,
            message: "Payment locked successfully".to_string(),
            timestamp: Clock::get()?.unix_timestamp,
        });

        profile.notifications.push(DispatchNotification {
            dispatch_id: dispatch.id,
            sender: ctx.accounts.receiver.key(),
            message: "Payment locked by receiver".to_string(),
            timestamp: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    pub fn store_sensor_data(
        ctx: Context<StoreSensorData>,
        weight: f32,
        latitude: f64,
        longitude: f64,
    ) -> Result<()> {
        let ledger = &mut ctx.accounts.ledger;
        let dispatch = &ctx.accounts.dispatch;

        // Initialize ledger if it's the first time (when using init_if_needed)
        if ledger.entries.is_empty() && ledger.dispatch_id == 0 {
            ledger.dispatch_id = dispatch.id;
            ledger.entries = vec![];
        }

        let timestamp = Clock::get()?.unix_timestamp;
        ledger.entries.push(SensorEntry {
            timestamp,
            weight,
            latitude,
            longitude,
        });

        Ok(())
    }

    pub fn confirm_delivery(
        ctx: Context<ConfirmDelivery>,
        latitude: f64,
        longitude: f64,
    ) -> Result<()> {
        let dispatch = &mut ctx.accounts.dispatch;
        let profile = &mut ctx.accounts.sender_profile;
        let ledger = &ctx.accounts.ledger;

        let tolerance = 0.001;
        require!(
            (latitude - dispatch.destination_lat).abs() < tolerance
                && (longitude - dispatch.destination_lng).abs() < tolerance,
            CustomError::LocationMismatch
        );

        dispatch.gps_confirmed = true;
        dispatch.load_validated = true;

        if !dispatch.is_payment_released {
            dispatch.is_payment_released = true;

            let precision_factor = 1_000u64;

            let latest_weight = ledger
                .entries
                .last()
                .map(|entry| (entry.weight as f64 * precision_factor as f64) as u64)
                .unwrap_or((dispatch.total_load_tons as f64 * precision_factor as f64) as u64);

            let actual_payment = (latest_weight * dispatch.cost_per_ton) / precision_factor;
            let refund_amount = dispatch.total_cost.saturating_sub(actual_payment);

            let dispatch_id_bytes = dispatch.id.to_le_bytes();
            let escrow_bump = ctx.bumps.escrow;

            // Transfer actual payment to sender
            if actual_payment > 0 {
                invoke_signed(
                    &system_instruction::transfer(
                        ctx.accounts.escrow.key,
                        ctx.accounts.sender.key,
                        actual_payment,
                    ),
                    &[
                        ctx.accounts.escrow.to_account_info(),
                        ctx.accounts.sender.to_account_info(),
                        ctx.accounts.system_program.to_account_info(),
                    ],
                    &[&[b"escrow", &dispatch_id_bytes, &[escrow_bump]]],
                )?;
            }

            // Refund excess to receiver if any
            if refund_amount > 0 {
                invoke_signed(
                    &system_instruction::transfer(
                        ctx.accounts.escrow.key,
                        ctx.accounts.receiver.key,
                        refund_amount,
                    ),
                    &[
                        ctx.accounts.escrow.to_account_info(),
                        ctx.accounts.receiver.to_account_info(),
                        ctx.accounts.system_program.to_account_info(),
                    ],
                    &[&[b"escrow", &dispatch_id_bytes, &[escrow_bump]]],
                )?;
            }
        }

        dispatch.status = DispatchStatus::Delivered;
        profile.in_transit_dispatches -= 1;
        profile.delivered_dispatches += 1;
        profile.notifications.push(DispatchNotification {
            dispatch_id: dispatch.id,
            sender: ctx.accounts.receiver.key(),
            message: "Delivery confirmed and payment processed".to_string(),
            timestamp: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    pub fn revert_dispatch(ctx: Context<RevertDispatch>) -> Result<()> {
        let dispatch = &mut ctx.accounts.dispatch;
        let sender_profile = &mut ctx.accounts.sender_profile;

        require!(!dispatch.is_payment_released, CustomError::AlreadyPaid);
        require!(
            dispatch.status == DispatchStatus::InTransit
                || dispatch.status == DispatchStatus::Pending,
            CustomError::InvalidStatus
        );

        // If dispatch is in transit, refund the payment to receiver
        if dispatch.status == DispatchStatus::InTransit {
            let dispatch_id_bytes = dispatch.id.to_le_bytes();
            let escrow_bump = ctx.bumps.escrow;

            invoke_signed(
                &system_instruction::transfer(
                    ctx.accounts.escrow.key,
                    ctx.accounts.receiver.key,
                    dispatch.total_cost,
                ),
                &[
                    ctx.accounts.escrow.to_account_info(),
                    ctx.accounts.receiver.to_account_info(),
                    ctx.accounts.system_program.to_account_info(),
                ],
                &[&[b"escrow", &dispatch_id_bytes, &[escrow_bump]]],
            )?;

            dispatch.is_payment_released = true;
            sender_profile.in_transit_dispatches =
                sender_profile.in_transit_dispatches.saturating_sub(1);
        } else {
            // If pending, just update the count
            sender_profile.pending_dispatches = sender_profile.pending_dispatches.saturating_sub(1);
        }

        dispatch.status = DispatchStatus::Cancelled;

        Ok(())
    }

    pub fn initialize_counter(ctx: Context<InitializeCounter>) -> Result<()> {
        let counter = &mut ctx.accounts.counter;
        counter.count = 0;
        Ok(())
    }
    pub fn initialize_registry(ctx: Context<InitializeRegistry>) -> Result<()> {
        let registry = &mut ctx.accounts.registry;
        registry.all_dispatch_ids = vec![];
        Ok(())
    }
    pub fn initialize_ledger(ctx: Context<InitializeLedger>, dispatch_id: u64) -> Result<()> {
        let ledger = &mut ctx.accounts.ledger;
        ledger.dispatch_id = dispatch_id;
        ledger.entries = vec![];
        Ok(())
    }
    pub fn initialize_vehicle(
        ctx: Context<InitializeVehicle>,
        vehicle_number: String,
    ) -> Result<()> {
        let vehicle_account = &mut ctx.accounts.vehicle_account;
        vehicle_account.vehicle_number = vehicle_number;
        vehicle_account.dispatch_ids = vec![];
        Ok(())
    }
}

// CONTEXTS

#[derive(Accounts)]
pub struct InitializeCompany<'info> {
    #[account(init, payer = authority, space = 8 + 1024, seeds = [b"profile", authority.key().as_ref()], bump)]
    pub profile: Account<'info, CompanyProfile>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeDispatch<'info> {
    #[account(init, payer = sender, space = 8 + 512, seeds = [b"dispatch", sender.key().as_ref(), &counter.count.to_le_bytes()], bump)]
    pub dispatch: Account<'info, Dispatch>,
    #[account(mut, seeds = [b"profile", sender.key().as_ref()], bump)]
    pub sender_profile: Account<'info, CompanyProfile>,
    #[account(mut, seeds = [b"profile", receiver.key().as_ref()], bump)]
    pub receiver_profile: Account<'info, CompanyProfile>,
    // FIXED: Remove the seeds constraint and make it mutable but not init
    #[account(mut)]
    pub vehicle_account: Account<'info, VehicleAccount>,
    #[account(mut)]
    pub counter: Account<'info, DispatchCounter>,
    #[account(mut)]
    pub registry: Account<'info, DispatchRegistry>,
    #[account(mut)]
    pub sender: Signer<'info>,
    /// CHECK: Just a key
    pub receiver: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct LockPayment<'info> {
    #[account(mut)]
    pub dispatch: Account<'info, Dispatch>,

    #[account(mut, seeds = [b"profile", dispatch.sender.as_ref()], bump)]
    pub sender_profile: Account<'info, CompanyProfile>,
    #[account(mut, seeds = [b"profile", dispatch.receiver.as_ref()], bump)]
    pub receiver_profile: Account<'info, CompanyProfile>,
    #[account(mut)]
    pub receiver: Signer<'info>, // receiver must be signer to approve payment

    #[account(mut, seeds = [b"escrow", &dispatch.id.to_le_bytes()], bump)]
    pub escrow: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(weight: f32, latitude: f64, longitude: f64)]
pub struct StoreSensorData<'info> {
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + 8 + 4 + (28 * 200), // Same space calculation as InitializeLedger
        seeds = [b"ledger", &dispatch.id.to_le_bytes()[..]],
        bump
    )]
    pub ledger: Account<'info, DispatchLedger>,

    #[account(mut, seeds = [b"dispatch", dispatch.sender.as_ref(), &dispatch.id.to_le_bytes()], bump)]
    pub dispatch: Account<'info, Dispatch>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ConfirmDelivery<'info> {
    #[account(mut)]
    pub dispatch: Account<'info, Dispatch>,
    #[account(mut, seeds = [b"profile", dispatch.sender.as_ref()], bump)]
    pub sender_profile: Account<'info, CompanyProfile>,
    #[account(mut, seeds = [b"escrow", &dispatch.id.to_le_bytes()], bump)]
    pub escrow: SystemAccount<'info>,
    #[account(seeds = [b"ledger", &dispatch.id.to_le_bytes()[..]], bump)]
    pub ledger: Account<'info, DispatchLedger>,
    /// CHECK: This is the sender who will receive the payment
    #[account(mut)]
    pub sender: AccountInfo<'info>,
    #[account(mut)]
    pub receiver: AccountInfo<'info>,
    pub system_program: Program<'info, System>, // ✅ ADD THIS (like in LockPayment)
}

#[derive(Accounts)]
pub struct RevertDispatch<'info> {
    #[account(mut)]
    pub dispatch: Account<'info, Dispatch>,
    #[account(mut)]
    pub sender_profile: Account<'info, CompanyProfile>,
    #[account(mut, seeds = [b"escrow", &dispatch.id.to_le_bytes()], bump)]
    pub escrow: SystemAccount<'info>,
    #[account(mut)]
    pub receiver: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
    pub sender: Signer<'info>,
}

#[derive(Accounts)]
pub struct InitializeCounter<'info> {
    #[account(init, payer = authority, space = 8 + 8, seeds = [b"counter"], bump)]
    pub counter: Account<'info, DispatchCounter>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(init, payer = authority, space = 8 + 8 + (8 * 1000), seeds = [b"registry"], bump)]
    pub registry: Account<'info, DispatchRegistry>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(dispatch_id: u64)]
pub struct InitializeLedger<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 8 + 4 + (28 * 200),  // You may adjust 1000 as per requirement,
        seeds = [b"ledger", &dispatch_id.to_le_bytes()[..]],
        bump
    )]
    pub ledger: Account<'info, DispatchLedger>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(vehicle_number: String)]
pub struct InitializeVehicle<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 4 + vehicle_number.len() + 4 + (8 * 100) + 4 + (1 * 100),
        seeds = [b"vehicle", vehicle_number.as_bytes()],
        bump
    )]
    pub vehicle_account: Account<'info, VehicleAccount>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

// STATE ACCOUNTS

#[account]
pub struct CompanyProfile {
    pub authority: Pubkey,
    pub total_dispatches: u64,
    pub pending_dispatches: u64,
    pub in_transit_dispatches: u64,
    pub delivered_dispatches: u64,
    pub total_revenue: u64,
    pub total_load: u64,
    pub dispatch_ids: Vec<u64>,
    pub notifications: Vec<DispatchNotification>,
}

#[account]
pub struct Dispatch {
    pub id: u64,
    pub sender: Pubkey,
    pub receiver: Pubkey,
    pub total_load_tons: u32,
    pub cost_per_ton: u64,
    pub total_cost: u64,
    pub gps_confirmed: bool,
    pub load_validated: bool,
    pub is_payment_released: bool,
    pub created_at: i64,
    pub driver_name: String,
    pub vehicle_number: String,
    pub material: String,
    pub status: DispatchStatus,
    pub destination_lat: f64,
    pub destination_lng: f64,
    pub source_lat: f64,
    pub source_lng: f64,
}

#[account]
pub struct DispatchLedger {
    pub dispatch_id: u64,
    pub entries: Vec<SensorEntry>,
}

#[account]
pub struct DispatchCounter {
    pub count: u64,
}

#[account]
pub struct DispatchRegistry {
    pub all_dispatch_ids: Vec<u64>,
}

#[account]
pub struct VehicleAccount {
    pub vehicle_number: String,
    pub dispatch_ids: Vec<u64>, // store only IDs
}

// ENUMS AND STRUCTS

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq)]
pub enum DispatchStatus {
    Pending,
    InTransit,
    Delivered,
    Failed,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct DispatchNotification {
    pub dispatch_id: u64,
    pub sender: Pubkey,
    pub message: String,
    pub timestamp: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct SensorEntry {
    pub timestamp: i64,
    pub weight: f32,
    pub latitude: f64,
    pub longitude: f64,
}

#[error_code]
pub enum CustomError {
    #[msg("Insufficient funds for locking payment.")]
    InsufficientFunds,
    #[msg("Payment already released.")]
    AlreadyPaid,
    #[msg("Destination coordinates do not match.")]
    LocationMismatch,
    #[msg("Invalid dispatch status for this operation.")]
    InvalidStatus,
    #[msg("Unauthorized sender.")]
    UnauthorizedSender,
    #[msg("Vehicle not found.")]
    VehicleNotFound,
}

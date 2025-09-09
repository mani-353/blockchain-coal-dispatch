const express = require('express');
const bodyParser = require('body-parser');
const { getProgram, getProvider } = require('./anchorUtils');
const anchor = require('@project-serum/anchor');
const { PublicKey, SystemProgram } = require('@solana/web3.js');
const BN = require('bn.js');

const app = express();
app.use(bodyParser.json());

app.get('/sensor', (req, res) => {
    console.log("✅ GET /sensor called");
    res.status(200).json({ message: 'Hello from server!' });
});

app.post('/sensor', async (req, res) => {
    try {
        const { weight, lat, lon, vehicleNumber } = req.body;

        console.log(`📡 Received sensor data: weight=${weight}, lat=${lat}, lon=${lon}, vehicle=${vehicleNumber}`);

        // Validate required fields
        if (!weight || !lat || !lon || !vehicleNumber) {
            return res.status(400).json({
                error: "Missing required fields: weight, lat, lon, vehicleNumber"
            });
        }

        const program = getProgram();
        const provider = getProvider();
        const signer = provider.wallet.payer;

        // Step 1: Get vehicle account to find active dispatch
        const [vehiclePDA] = await PublicKey.findProgramAddress(
            [Buffer.from("vehicle"), Buffer.from(vehicleNumber)],
            program.programId
        );

        let vehicleAccount;
        try {
            vehicleAccount = await program.account.vehicleAccount.fetch(vehiclePDA);
            console.log("✅ Vehicle found with", vehicleAccount.dispatchIds.length, "dispatches");
        } catch (err) {
            return res.status(400).json({
                error: `Vehicle ${vehicleNumber} not found. Register vehicle first.`
            });
        }

        // Step 2: Find active dispatch (InTransit status)
        let activeDispatchId = null;
        for (let i = 0; i < vehicleAccount.dispatchIds.length; i++) {
            const status = vehicleAccount.currentDispatchStatuses[i];
            // Check if status is InTransit (assuming it's an object with inTransit property)
            if (status && typeof status === 'object' && 'inTransit' in status) {
                activeDispatchId = vehicleAccount.dispatchIds[i];
                break;
            }
        }

        if (!activeDispatchId) {
            return res.status(400).json({
                error: `No active dispatch found for vehicle ${vehicleNumber}`
            });
        }

        console.log("✅ Active dispatch ID:", activeDispatchId.toString());

        // Step 3: We need to find the sender of this dispatch
        // Since we can't easily query all dispatches, let's try a different approach
        // We'll search through potential senders or use registry

        const dispatchIdBN = new BN(activeDispatchId);
        const dispatchIdBuffer = dispatchIdBN.toArrayLike(Buffer, "le", 8);

        // Try to get dispatch registry to find all dispatch info
        const [registryPDA] = await PublicKey.findProgramAddress(
            [Buffer.from("registry")],
            program.programId
        );

        let registryAccount;
        try {
            registryAccount = await program.account.dispatchRegistry.fetch(registryPDA);
        } catch (err) {
            return res.status(400).json({
                error: "Dispatch registry not found"
            });
        }

        // This approach has limitations - we need a better way to find dispatch sender
        // For now, let's assume the signer is the sender (common case)
        const assumedSender = signer.publicKey;

        // Step 4: Derive dispatch and ledger PDAs
        const [dispatchPDA] = await PublicKey.findProgramAddress(
            [Buffer.from("dispatch"), assumedSender.toBuffer(), dispatchIdBuffer],
            program.programId
        );

        const [ledgerPDA] = await PublicKey.findProgramAddress(
            [Buffer.from("ledger"), dispatchIdBuffer],
            program.programId
        );

        // Step 5: Verify dispatch exists
        let dispatchAccount;
        try {
            dispatchAccount = await program.account.dispatch.fetch(dispatchPDA);
            console.log("✅ Dispatch found, ID:", dispatchAccount.id.toString());
        } catch (err) {
            return res.status(400).json({
                error: `Dispatch not found. Sender assumption may be wrong.`,
                hint: "Include sender public key in request for accurate PDA derivation"
            });
        }

        // Step 6: Store sensor data
        const tx = await program.methods
            .storeSensorData(weight, lat, lon)
            .accounts({
                ledger: ledgerPDA,
                dispatch: dispatchPDA,
                authority: signer.publicKey,
                systemProgram: SystemProgram.programId,
            })
            .signers([signer])
            .rpc();

        console.log("✅ Sensor data stored successfully. TX:", tx);
        res.status(200).json({
            message: "Sensor data stored successfully",
            transaction: tx,
            ledgerPDA: ledgerPDA.toBase58(),
            dispatchPDA: dispatchPDA.toBase58(),
            vehiclePDA: vehiclePDA.toBase58(),
            dispatchId: activeDispatchId.toString()
        });

    } catch (err) {
        console.error("❌ Error storing sensor data:", err);
        res.status(500).json({
            error: err.message || "Unknown error occurred",
            logs: err.logs || err.transactionLogs
        });
    }
});

// Better approach - include sender in payload
app.post('/sensor-with-sender', async (req, res) => {
    try {
        const { weight, lat, lon, vehicleNumber, senderAddress } = req.body;

        console.log(`📡 Received sensor data: weight=${weight}, lat=${lat}, lon=${lon}, vehicle=${vehicleNumber}, sender=${senderAddress}`);

        const program = getProgram();
        const provider = getProvider();
        const signer = provider.wallet.payer;

        const senderPubkey = new PublicKey(senderAddress);

        // Derive vehicle PDA
        const [vehiclePDA] = await PublicKey.findProgramAddress(
            [Buffer.from("vehicle"), Buffer.from(vehicleNumber)],
            program.programId
        );

        const vehicleAccount = await program.account.vehicleAccount.fetch(vehiclePDA);

        const dispatchIds = vehicleAccount.dispatchIds;
        console.log(`✅ Vehicle ${vehicleNumber} has ${dispatchIds.length} dispatches`);

        let activeDispatchId = null;

        for (const dispatchId of dispatchIds) {
            const dispatchIdBuffer = new BN(dispatchId).toArrayLike(Buffer, "le", 8);

            const [dispatchPDA] = await PublicKey.findProgramAddress(
                [Buffer.from("dispatch"), senderPubkey.toBuffer(), dispatchIdBuffer],
                program.programId
            );

            try {
                const dispatch = await program.account.dispatch.fetch(dispatchPDA);

                // Compare status
                if (dispatch.status && typeof dispatch.status === 'object' && 'inTransit' in dispatch.status) {
                    activeDispatchId = dispatchId;
                    break;
                }
            } catch (fetchErr) {
                console.warn(`⚠️ Could not fetch dispatch ${dispatchId}`, fetchErr.message);
            }
        }

        if (!activeDispatchId) {
            return res.status(404).json({
                error: "No dispatch with 'inTransit' status found for vehicle"
            });
        }

        const dispatchIdBuffer = new BN(activeDispatchId).toArrayLike(Buffer, "le", 8);

        const [dispatchPDA] = await PublicKey.findProgramAddress(
            [Buffer.from("dispatch"), senderPubkey.toBuffer(), dispatchIdBuffer],
            program.programId
        );

        const [ledgerPDA] = await PublicKey.findProgramAddress(
            [Buffer.from("ledger"), dispatchIdBuffer],
            program.programId
        );

        const tx = await program.methods
            .storeSensorData(weight, lat, lon)
            .accounts({
                ledger: ledgerPDA,
                dispatch: dispatchPDA,
                authority: signer.publicKey,
                systemProgram: SystemProgram.programId,
            })
            .signers([signer])
            .rpc();

        console.log("✅ Sensor data stored successfully. TX:", tx);
        res.status(200).json({
            message: "Sensor data stored successfully",
            transaction: tx,
            dispatchId: activeDispatchId.toString()
        });

    } catch (err) {
        console.error("❌ Error:", err);
        res.status(500).json({ error: err.message });
    }
});


app.listen(3000, () => {
    console.log("🚀 Server running at http://localhost:3000");
    console.log("📋 Available endpoints:");
    console.log("  GET  /sensor - Health check");
    console.log("  POST /sensor - Store sensor data (assumes signer is sender)");
    console.log("  POST /sensor-with-sender - Store sensor data (requires sender address)");
});
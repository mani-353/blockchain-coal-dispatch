const { getProgram, getProvider } = require('./AnchorUtils');
const anchor = require('@project-serum/anchor');

// Change to actual timestamp used in POST (manually or store it)
const timestamp = 1717177777000;

(async () => {
    const program = getProgram();
    const provider = getProvider();
    const signer = provider.wallet.payer;

    const [sensorDataPDA] = await anchor.web3.PublicKey.findProgramAddress(
        [
            Buffer.from("sensor"),
            signer.publicKey.toBuffer(),
            new anchor.BN(timestamp).toArrayLike(Buffer, "le", 8),
        ],
        program.programId
    );

    try {
        const data = await program.account.sensorData.fetch(sensorDataPDA);
        console.log("📡 Sensor Data from blockchain:");
        console.log(data);
    } catch (e) {
        console.error("❌ Failed to fetch sensor data:", e);
    }
})();

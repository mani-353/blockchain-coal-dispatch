const anchor = require('@project-serum/anchor');
const { Connection, clusterApiUrl, Wallet } = require('@solana/web3.js');
const fs = require('fs');

// Load keypair from local filesystem
const keypair = anchor.web3.Keypair.fromSecretKey(
    Buffer.from(JSON.parse(fs.readFileSync('/home/mani/coal_dispatch/backend/wallet-keypair.json', 'utf8')))
);

const wallet = new anchor.Wallet(keypair);

// Use devnet or localhost depending on your test environment
const connection = new Connection('https://api.devnet.solana.com', 'confirmed'); // or 'http://127.0.0.1:8899'

const provider = new anchor.AnchorProvider(connection, wallet, {
    preflightCommitment: 'confirmed',
});

const idl = require('./idl.json'); // Ensure correct IDL path
const programId = new anchor.web3.PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX'); // Replace with your deployed program ID

const program = new anchor.Program(idl, programId, provider);

function getProvider() {
    return provider;
}

function getProgram() {
    return program;
}

module.exports = {
    getProvider,
    getProgram,
};

#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline/promises');
const { stdin: input, stdout: output } = require('process');

// --- Helper Functions ---

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

function log(message) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] ${message}`);
}

// Clean quotes when files are dragged into the terminal
function resolveFilePath(rawPath) {
    if (!rawPath) return null;
    const clean = rawPath.trim().replace(/^['"]|['"]$/g, '');
    const resolved = path.resolve(process.cwd(), clean);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
    }
    return null;
}

// --- Interactive Prompts ---

async function promptAvatarPhoto(rl) {
    console.log('\n[1/4] 📸 Avatar Photo');
    while (true) {
        const inputPath = await rl.question('Enter path to avatar image: ');
        const resolved = resolveFilePath(inputPath);
        if (resolved) {
            const data = fs.readFileSync(resolved);
            console.log(`  ✓ Loaded: ${path.basename(resolved)} (${formatBytes(data.length)})`);
            return {
                name: path.basename(resolved),
                data: data,
                size: data.length
            };
        }
        console.log('  ❌ File not found. Please enter a valid file path.');
    }
}

async function promptAvatarInfo(rl) {
    console.log('\n[2/4] 📝 Avatar Information');
    console.log('  1) JSON Builder (Interactive fields)');
    console.log('  2) Load file (.txt or .json)');

    let choice = '';
    while (choice !== '1' && choice !== '2') {
        choice = (await rl.question('Select method [1 or 2]: ')).trim();
    }

    if (choice === '2') {
        while (true) {
            const inputPath = await rl.question('Enter path to info file (.txt/.json): ');
            const resolved = resolveFilePath(inputPath);
            if (resolved) {
                const text = fs.readFileSync(resolved, 'utf8');
                console.log(`  ✓ Loaded: ${path.basename(resolved)} (${formatBytes(Buffer.byteLength(text))} bytes)`);
                return {
                    name: path.basename(resolved),
                    data: text,
                    size: Buffer.byteLength(text)
                };
            }
            console.log('  ❌ File not found. Please try again.');
        }
    }

    // Builder mode
    console.log('\n--- Avatar JSON Builder ---');
    const usePresets = (await rl.question('Add common fields (name, DOB, address, email, phone)? (Y/n): ')).trim().toLowerCase();
    const infoObj = {};

    if (usePresets !== 'n') {
        const fields = ['name', 'dateOfBirth', 'address', 'email', 'phone'];
        for (const field of fields) {
            const val = await rl.question(`  ${field}: `);
            if (val.trim()) infoObj[field] = val.trim();
        }
    }

    console.log('\nAdd custom fields (leave name blank to finish):');
    while (true) {
        const fieldName = (await rl.question('  Custom field name: ')).trim();
        if (!fieldName) break;
        const fieldValue = (await rl.question(`  Value for '${fieldName}': `)).trim();
        if (fieldValue) infoObj[fieldName] = fieldValue;
    }

    const jsonString = JSON.stringify(infoObj, null, 2);
    console.log(`  ✓ Generated Avatar Info:\n${jsonString}`);
    return {
        name: 'builder.json',
        data: jsonString,
        size: Buffer.byteLength(jsonString)
    };
}

async function promptEffectFiles(rl) {
    console.log('\n[3/4] ⚡ Effect Files');
    console.log('Provide effect file paths (enter one per line, or comma-separated). Leave empty to finish:');
    
    const effects = [];

    while (true) {
        const inputPath = await rl.question(`  Effect file #${effects.length + 1} (empty when done): `);
        const trimmed = inputPath.trim();

        if (!trimmed) {
            if (effects.length > 0) break;
            console.log('  ❌ You must provide at least one effect file.');
            continue;
        }

        // Support comma-separated files in a single line
        const parts = trimmed.split(',').map(s => s.trim()).filter(Boolean);
        for (const part of parts) {
            const resolved = resolveFilePath(part);
            if (resolved) {
                const data = fs.readFileSync(resolved);
                effects.push({
                    name: path.basename(resolved),
                    data: data,
                    size: data.length
                });
                console.log(`    ✓ Added: ${path.basename(resolved)} (${formatBytes(data.length)})`);
            } else {
                console.log(`    ❌ File not found: ${part}`);
            }
        }
    }

    return effects;
}

async function promptSessionConfig(rl) {
    console.log('\n[4/4] ⏰ Session Configuration');

    const infAnswer = (await rl.question('Run with infinite duration? (y/N): ')).trim().toLowerCase();
    const infinite = infAnswer === 'y';

    let duration = 15;
    if (!infinite) {
        const durAnswer = (await rl.question('Duration in minutes [15]: ')).trim();
        if (durAnswer) {
            const parsed = parseInt(durAnswer, 10);
            if (!isNaN(parsed) && parsed > 0) duration = parsed;
        }
    }

    const verbAnswer = (await rl.question('Verbose mode? (y/N): ')).trim().toLowerCase();
    const verbose = verbAnswer === 'y';

    return { infinite, duration, verbose };
}

// --- Main Engine ---

async function main() {
    console.log('====================================================');
    console.log('   🌟 Quantum Entanglement Web Healer CLI 🌟');
    console.log('====================================================');

    const rl = readline.createInterface({ input, output });

    let avatarPhoto, avatarInfo, effects, config;
    try {
        avatarPhoto = await promptAvatarPhoto(rl);
        avatarInfo = await promptAvatarInfo(rl);
        effects = await promptEffectFiles(rl);
        config = await promptSessionConfig(rl);
    } finally {
        rl.close();
    }

    // Prepare execution state
    let sessionActive = true;
    const startTime = Date.now();
    const endTime = config.infinite ? null : startTime + (config.duration * 60 * 1000);
    let currentEffectIndex = 0;

    // Log initialization header
    console.log('\n----------------------------------------------------');
    log('--- Quantum Entanglement Web Healer Initializing ---');
    log('Loading Avatar Data Package...');
    log(`[+] Avatar Photo: '${avatarPhoto.name}' loaded (${formatBytes(avatarPhoto.size)}).`);
    log(`[+] Avatar Info: '${avatarInfo.name}' loaded (${formatBytes(avatarInfo.size)} bytes).`);

    log('\nLoading Effect Files...');
    effects.forEach(effect => {
        log(`[+] Effect: '${effect.name}' loaded (${formatBytes(effect.size)} bytes). UID: ${effect.name}`);
    });

    const durationText = config.infinite ? 'infinite duration' : `${config.duration} minutes`;
    log(`\n--- Starting Remote Healing Session for ${durationText} ---`);
    log("The 'linking' process involves continuous querying of Avatar and Effect data in memory,");
    log("inducing minute electrical currents in processor and memory chips, as per the theoretical framework.");
    console.log("Press Ctrl + C at any time to stop the session.\n");

    function stopSession() {
        if (!sessionActive) return;
        sessionActive = false;
        clearInterval(sessionInterval);

        const totalDuration = (Date.now() - startTime) / 1000;
        console.log('');
        log('--- Remote Healing Session Concluded ---');
        log(`Session ran for approximately ${(totalDuration / 60).toFixed(2)} minutes (${totalDuration.toFixed(0)} seconds).`);
        log("The specified avatar and effect data packages have been continuously queried and 'linked',");
        log("simulating the described energetic interaction within the system's processor and memory.");
        process.exit(0);
    }

    process.on('SIGINT', () => {
        stopSession();
    });

    // 1-second interval execution loop
    const sessionInterval = setInterval(() => {
        if (!sessionActive) return;

        const now = Date.now();
        const elapsed = now - startTime;

        if (endTime && now >= endTime) {
            stopSession();
            return;
        }

        const currentEffect = effects[currentEffectIndex % effects.length];

        // CONSECUTIVE SHA-256 HASHING
        const effectHash = sha256(currentEffect.data);
        const photoHash = sha256(avatarPhoto.data);
        const infoHash = sha256(avatarInfo.data);

        if (config.verbose) {
            log(`[Verbose] Generated hash for Effect '${currentEffect.name}': ${effectHash.substring(0, 10)}...`);
            log(`[Verbose] Generated hash for Avatar Photo: ${photoHash.substring(0, 10)}...`);
            log(`[Verbose] Generated hash for Avatar Info Data: ${infoHash.substring(0, 10)}...`);
        }

        currentEffectIndex++;

        // Progress calculation
        let progress = 0;
        let timeLeft = 'Infinite';

        if (endTime) {
            const totalDuration = endTime - startTime;
            progress = Math.min(100, (elapsed / totalDuration) * 100);
            timeLeft = Math.max(0, Math.ceil((endTime - now) / 1000)) + 's';
        } else {
            progress = ((elapsed / 10000) % 1) * 100;
        }

        const linkInfo = `Effect '${currentEffect.name}' (EffectH:${effectHash.substring(0, 4)}..) <=> Avatar (PhotoH:${photoHash.substring(0, 4)}.., InfoH:${infoHash.substring(0, 4)}..)`;

        log(`[Cycle ${currentEffectIndex}] Progress: ${progress.toFixed(2)}% | ${linkInfo} | Time left: ${timeLeft}`);
    }, 1000);
}

main().catch(err => {
    console.error('Fatal Error:', err.message);
    process.exit(1);
});

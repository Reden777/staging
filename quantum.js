#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseArgs } = require('util');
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

function resolveFilePath(rawPath) {
    if (!rawPath) return null;
    const clean = rawPath.trim().replace(/^['"]|['"]$/g, '');
    const resolved = path.resolve(process.cwd(), clean);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
    }
    return null;
}

function printHelp() {
    console.log(`
🌟 Quantum Entanglement Web Healer (CLI) 🌟

Usage:
  node quantum-cli.js [options]

Options:
  -p, --photo <path>        Path to avatar photo (image file)
  -i, --info <path>         Path to avatar info file (.json or .txt)
      --info-json <json>    Avatar info as an inline JSON string
  -e, --effects <paths...>  Effect file path(s) (repeatable or comma-separated)
  -d, --duration <minutes>  Duration in minutes (default: 15)
      --infinite            Run continuously until stopped with Ctrl+C
  -v, --verbose             Detailed per-cycle hash logging
      --interactive         Force interactive prompt mode
  -h, --help                Display this help screen

Examples:
  # 1. Run fully automated via flags:
  node quantum-cli.js -p ./face.jpg -i ./info.json -e ./freq.mp3 -e ./sigil.png -d 30 -v

  # 2. Run with inline JSON and infinite duration:
  node quantum-cli.js -p ./face.jpg --info-json '{"name":"John Doe"}' -e ./freq.mp3 --infinite

  # 3. Comma-separated effect files:
  node quantum-cli.js -p ./face.jpg -i ./info.json -e "sound.mp3, mandala.png"

  # 4. Interactive wizard (no flags):
  node quantum-cli.js
`);
}

// --- Interactive Prompts (fallback for missing options) ---

async function promptAvatarPhoto(rl) {
    console.log('\n📸 Avatar Photo');
    while (true) {
        const inputPath = await rl.question('Enter path to avatar image: ');
        const resolved = resolveFilePath(inputPath);
        if (resolved) {
            const data = fs.readFileSync(resolved);
            console.log(`  ✓ Loaded: ${path.basename(resolved)} (${formatBytes(data.length)})`);
            return { name: path.basename(resolved), data, size: data.length };
        }
        console.log('  ❌ File not found. Please try again.');
    }
}

async function promptAvatarInfo(rl) {
    console.log('\n📝 Avatar Information');
    console.log('  1) JSON Builder (interactive fields)');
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
                return { name: path.basename(resolved), data: text, size: Buffer.byteLength(text) };
            }
            console.log('  ❌ File not found. Please try again.');
        }
    }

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
    return { name: 'builder.json', data: jsonString, size: Buffer.byteLength(jsonString) };
}

async function promptEffectFiles(rl) {
    console.log('\n⚡ Effect Files');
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

        const parts = trimmed.split(',').map(s => s.trim()).filter(Boolean);
        for (const part of parts) {
            const resolved = resolveFilePath(part);
            if (resolved) {
                const data = fs.readFileSync(resolved);
                effects.push({ name: path.basename(resolved), data, size: data.length });
                console.log(`    ✓ Added: ${path.basename(resolved)} (${formatBytes(data.length)})`);
            } else {
                console.log(`    ❌ File not found: ${part}`);
            }
        }
    }
    return effects;
}

// --- Main CLI Engine ---

async function main() {
    const cliOptions = {
        photo: { type: 'string', short: 'p' },
        info: { type: 'string', short: 'i' },
        'info-json': { type: 'string' },
        effects: { type: 'string', short: 'e', multiple: true },
        duration: { type: 'string', short: 'd' },
        infinite: { type: 'boolean' },
        verbose: { type: 'boolean', short: 'v' },
        interactive: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' }
    };

    let args;
    try {
        args = parseArgs({ options: cliOptions, allowPositionals: true, strict: false });
    } catch (e) {
        console.error(`Argument error: ${e.message}`);
        console.log('Use -h or --help for usage information.');
        process.exit(1);
    }

    const values = args.values;

    if (values.help) {
        printHelp();
        process.exit(0);
    }

    console.log('====================================================');
    console.log('   🌟 Quantum Entanglement Web Healer CLI 🌟');
    console.log('====================================================');

    let avatarPhoto = null;
    let avatarInfo = null;
    let effects = [];

    // 1. Process Avatar Photo flag
    if (values.photo) {
        const resolved = resolveFilePath(values.photo);
        if (!resolved) {
            console.error(`❌ Avatar photo not found: ${values.photo}`);
            process.exit(1);
        }
        const data = fs.readFileSync(resolved);
        avatarPhoto = { name: path.basename(resolved), data, size: data.length };
        console.log(`✓ Loaded Photo: ${avatarPhoto.name} (${formatBytes(avatarPhoto.size)})`);
    }

    // 2. Process Avatar Info flag
    if (values['info-json']) {
        try {
            JSON.parse(values['info-json']); // Validate JSON
            avatarInfo = {
                name: 'inline-data.json',
                data: values['info-json'],
                size: Buffer.byteLength(values['info-json'])
            };
            console.log(`✓ Loaded Info: Inline JSON (${formatBytes(avatarInfo.size)} bytes)`);
        } catch {
            console.error('❌ Invalid JSON supplied to --info-json');
            process.exit(1);
        }
    } else if (values.info) {
        const resolved = resolveFilePath(values.info);
        if (!resolved) {
            console.error(`❌ Avatar info file not found: ${values.info}`);
            process.exit(1);
        }
        const text = fs.readFileSync(resolved, 'utf8');
        avatarInfo = { name: path.basename(resolved), data: text, size: Buffer.byteLength(text) };
        console.log(`✓ Loaded Info: ${avatarInfo.name} (${formatBytes(avatarInfo.size)} bytes)`);
    }

    // 3. Process Effect Files flags
    if (values.effects && values.effects.length > 0) {
        // Flatten multiple flags or comma-separated lists
        const rawPaths = values.effects.flatMap(e => e.split(',')).map(s => s.trim()).filter(Boolean);
        for (const raw of rawPaths) {
            const resolved = resolveFilePath(raw);
            if (!resolved) {
                console.error(`❌ Effect file not found: ${raw}`);
                process.exit(1);
            }
            const data = fs.readFileSync(resolved);
            effects.push({ name: path.basename(resolved), data, size: data.length });
        }
        console.log(`✓ Loaded ${effects.length} Effect File(s)`);
    }

    // 4. Fallback to interactive prompts for any missing required data
    const isInteractiveRequested = values.interactive || (!avatarPhoto || !avatarInfo || effects.length === 0);

    if (isInteractiveRequested) {
        const rl = readline.createInterface({ input, output });
        try {
            if (!avatarPhoto) avatarPhoto = await promptAvatarPhoto(rl);
            if (!avatarInfo) avatarInfo = await promptAvatarInfo(rl);
            if (effects.length === 0) effects = await promptEffectFiles(rl);
        } finally {
            rl.close();
        }
    }

    // 5. Session Configuration
    const infinite = Boolean(values.infinite);
    let duration = 15;
    if (values.duration) {
        const parsed = parseInt(values.duration, 10);
        if (isNaN(parsed) || parsed <= 0) {
            console.error('❌ Duration must be a positive integer (minutes).');
            process.exit(1);
        }
        duration = parsed;
    }
    const verbose = Boolean(values.verbose);

    // --- Execution ---
    let sessionActive = true;
    const startTime = Date.now();
    const endTime = infinite ? null : startTime + (duration * 60 * 1000);
    let currentEffectIndex = 0;

    console.log('\n----------------------------------------------------');
    log('--- Quantum Entanglement Web Healer Initializing ---');
    log('Loading Avatar Data Package...');
    log(`[+] Avatar Photo: '${avatarPhoto.name}' loaded (${formatBytes(avatarPhoto.size)}).`);
    log(`[+] Avatar Info: '${avatarInfo.name}' loaded (${formatBytes(avatarInfo.size)} bytes).`);

    log('\nLoading Effect Files...');
    effects.forEach(effect => {
        log(`[+] Effect: '${effect.name}' loaded (${formatBytes(effect.size)} bytes). UID: ${effect.name}`);
    });

    const durationText = infinite ? 'infinite duration' : `${duration} minutes`;
    log(`\n--- Starting Remote Healing Session for ${durationText} ---`);
    log("The 'linking' process involves continuous querying of Avatar and Effect data in memory,");
    log("inducing minute electrical currents in processor and memory chips.");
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

        if (verbose) {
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

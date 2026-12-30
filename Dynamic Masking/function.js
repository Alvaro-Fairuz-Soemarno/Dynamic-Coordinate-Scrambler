
//Arithmetics

function modPow(base, exp, mod) {
    let result = 1n;
    base = base % mod;
    while (exp > 0n) {
        if (exp % 2n === 1n) result = (result*base) % mod;
        exp = exp >> 1n;
        base = (base*base) % mod;
    }
    return result;
}

function modInverse(e, phi) {
    let T = 0n, newT = 1n;
    let R = phi, newR = e;
    while (newR !== 0n) {
        const quotient = R/newR;
        [T, newT] = [newT, T - quotient*newT];
        [R, newR] = [newR, R - quotient*newT];
    }
    if (R > 1n) throw new Error("e is not invertible");
    if (T < 0n) T += phi;
    return T;
}

//Cyrptographic Randomness & Primality


function rndmBigIntbtwn(min, max) {
    const range = max - min;
    const bitLength = range.toString(2).length;
    const byteLength = Math.ceil(bitLength/8);
    const mask = (1n << BigInt(bitLength)) - 1n;
    const bytes = new Uint8Array(byteLength)

    while (true) {
        crypto.getRandomValues(bytes);
        let rand = 0n;
        for (const b of bytes) {
            rand = (rand << 8n) | BigInt(b);
        }
        rand &= mask;
        if (rand <= range) return min + rand;
    }
}

function isProbablePrime(n, rounds = 16) {
    if (n < 2n) return false;
    const smallPrimes = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
    for (const p of smallPrimes) {
        if (n === p) return true;
        if (n % p === 0n) return false;
    }
    let d = n - 1n;
    let r = 0n;
    while (d % 2n === 0n) {
    d >>= 1n;
    r += 1n;
    }

    witnessLoop: for (let i = 0; i < rounds; i++) {
        const a = rndmBigIntbtwn(2n, n - 2n);
        let x = modPow(a, d, n);
        if (x === 1n || x === n - 1n) continue;

        for (let j = 1n; j < r; j++) {
            x = modPow(x, 2n, n);
            if (x === n - 1n) continue witnessLoop
        }
        return false; 
    }
    return true;
}

function generatePrime(bits) {
    const min = 1n << BigInt(bits - 1);
    const max = (1n << BigInt(bits)) - 1n;
    while (true) {
        let candidate = rndmBigIntbtwn(min, max) | 1n;
        if (isProbablePrime(candidate)) return candidate;
    }
}

//Ephemeral Key Generation

function generateEphemeralKeys(bitLength = 512) {
    const halfBits = Math.floor(bitLength);
    const e = 65537n;

    while (true) {
        const p = generatePrime(halfBits)
        const q = generatePrime(halfBits)
        if (p === q) continue;

        const n = p*q;
        const phi = (p - 1n)*(q - 1n);

        try {
            const d = modInverse(e, phi);
            return {
                publicKey: { e, n },
                privateKey: { d, n }
            };
        } 
        catch {
        }
    }
}

//Reversible Coordinate Padding

const PAYLOAD_SIZE = 25; 
const HEADER_MAGIC = 0x01;

function padCoordinates(lat, lon) {
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || alt < -441.5 || alt > 8848.86) {
        throw new Error("invalid latitude, longitude, or altitude range.");
    }
    const buffer = new Uint8Array(PAYLOAD_SIZE)
    const view = new DataView(buffer.buffer)

    buffer[0] = HEADER_MAGIC;

    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    buffer.set(salt, 1)

    const latInt = Math.round(lat*1_000_000);
    const lonInt = Math.round(lon*1_000_000);
    view.setInt32(17, latInt, false);
    view.setInt32(21, lonInt, false);

    let m = 0n;
    for (const byte of buffer) {
        m = (m << 8n) | BigInt(byte);
    }
    return m;
}

function unpadCoordinates(m) {
    const buffer = new Uint8Array(PAYLOAD_SIZE);
    let temp = m;

    for (let i = PAYLOAD_SIZE - 1; i >= 0; i--) {
        buffer[i] = Number(temp & 0xffn);
        temp >>= 8n;
    }

    if(temp !== 0n || buffer[0] !== HEADER_MAGIC) {
        throw new Error("Failed Unpadding: Invalid key or corrupted ciphertext.");
    }

    const view = new DataView(buffer.buffer)
    const lat = view.getInt32(17, false)/ 1_000_000;
    const lon = view.getInt32(21, false)/ 1_000_000;

    return { lat, lon };
}

//Scrambler

function scrambleCoordinates(lat, lon, publicKey) {
    const paddedMsg = padCoordinates(lat, lon);
    if (paddedMsg >= publicKey.n) {
        throw new Error("Modulus  n is too small for padded payload");
    }
    const cipherBigInt = modPow(paddedMsg, publicKey.e, publicKey.n);

    return cipherBigInt.toString(16)
}

function unscrambleCoordinates(cipherHex, privateKey) {
    const cipherBigInt = BigInt("0x" + cipherHex);
    const decryptedMsg = modPow(cipherBigInt, privateKey.d, privateKey.n);
    return unpadCoordinates(decryptedMsg);
}

//Tester

function createEphemeralLocationPacket(lat, lon) {
    const { publicKey, privateKey } = generateEphemeralKeys(512);

    const scrambledHex = scrambleCoordinates(lat, lon, publicKey);

    return { scrambledHex, publicKey, privateKey };
}

const testLat = 6.966667;
const testLon = 110.416664;

const packet1 = createEphemeralLocationPacket(testLat, testLon);
const packet2 = createEphemeralLocationPacket(testLat, testLon);

console.log("cipher 1:", packet1.scrambleCoordinates(lat, lon, publicKey));
console.log("cipher 2:", packet2.scrambleCoordinates(lat, lon, publicKey));

console.log("Restored 1:", unscrambleCoordinates(packet1.scrambleCoordinates(lat, lon, publicKey), packet2.scrambleCoordinates(lat, lon, publicKey)));
console.log("Restored 2:", unscrambleCoordinates(packet1.scrambleCoordinates(lat, lon, publicKey), packet2.scrambleCoordinates(lat, lon, publicKey)));


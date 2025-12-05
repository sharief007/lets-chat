// Encryption utilities using WebCrypto API

const PBKDF2_ITERATIONS = 100000
const KEY_LENGTH = 256

export class EncryptionService {
  private key: CryptoKey | null = null
  private keySource: 'webauthn' | 'pin' | null = null

  async initializeWithWebAuthn(): Promise<boolean> {
    try {
      // Check if WebAuthn PRF extension is supported
      if (!window.PublicKeyCredential) {
        return false
      }

      // Try to use existing credential with PRF extension
      const options: CredentialRequestOptions = {
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rpId: window.location.hostname,
          userVerification: 'required',
          extensions: {
            prf: {
              eval: {
                first: crypto.getRandomValues(new Uint8Array(32)),
              },
            },
          },
        },
      }

      const credential = await navigator.credentials.get(options) as any

      if (credential && credential.getClientExtensionResults().prf) {
        const prfOutput = credential.getClientExtensionResults().prf.results.first
        this.key = await this.deriveKeyFromBuffer(prfOutput)
        this.keySource = 'webauthn'
        return true
      }

      return false
    } catch (error) {
      console.error('WebAuthn PRF initialization failed:', error)
      return false
    }
  }

  async initializeWithPIN(pin: string, salt?: Uint8Array): Promise<Uint8Array> {
    if (!salt) {
      salt = crypto.getRandomValues(new Uint8Array(16))
    }

    const pinBuffer = new TextEncoder().encode(pin)
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      pinBuffer,
      'PBKDF2',
      false,
      ['deriveBits', 'deriveKey']
    )

    this.key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: KEY_LENGTH },
      false,
      ['encrypt', 'decrypt']
    )

    this.keySource = 'pin'
    return salt
  }

  private async deriveKeyFromBuffer(buffer: ArrayBuffer): Promise<CryptoKey> {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      buffer,
      'HKDF',
      false,
      ['deriveKey']
    )

    return crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: new Uint8Array(0),
        info: new TextEncoder().encode('chat-app-encryption'),
      },
      keyMaterial,
      { name: 'AES-GCM', length: KEY_LENGTH },
      false,
      ['encrypt', 'decrypt']
    )
  }

  async encrypt(data: Uint8Array): Promise<Uint8Array> {
    if (!this.key) {
      throw new Error('Encryption key not initialized')
    }

    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      this.key,
      data
    )

    // Prepend IV to encrypted data
    const result = new Uint8Array(iv.length + encrypted.byteLength)
    result.set(iv, 0)
    result.set(new Uint8Array(encrypted), iv.length)

    return result
  }

  async decrypt(data: Uint8Array): Promise<Uint8Array> {
    if (!this.key) {
      throw new Error('Encryption key not initialized')
    }

    // Extract IV from the beginning
    const iv = data.slice(0, 12)
    const encrypted = data.slice(12)

    const decrypted = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      this.key,
      encrypted
    )

    return new Uint8Array(decrypted)
  }

  isInitialized(): boolean {
    return this.key !== null
  }

  getKeySource(): 'webauthn' | 'pin' | null {
    return this.keySource
  }

  // Helper method to encrypt text
  async encryptText(text: string): Promise<Uint8Array> {
    const data = new TextEncoder().encode(text)
    return this.encrypt(data)
  }

  // Helper method to decrypt text
  async decryptText(data: Uint8Array): Promise<string> {
    const decrypted = await this.decrypt(data)
    return new TextDecoder().decode(decrypted)
  }

  clear() {
    this.key = null
    this.keySource = null
  }
}

export const encryption = new EncryptionService()

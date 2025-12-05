import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../auth/useAuth'
import { SignalingService } from '../signaling/SignalingService'
import { WebRTCConnection } from '../webrtc/WebRTCConnection'
import { storage } from '../storage/SQLiteStorage'
import { encryption } from '../crypto/EncryptionService'
import { config } from '../config'

interface Message {
  id: string
  timestamp: number
  sender: string
  text: string
  isOwn: boolean
}

export function ChatPage() {
  const { user, signOut } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [inputText, setInputText] = useState('')
  const [connectionState, setConnectionState] = useState<string>('disconnected')
  const [isEncryptionReady, setIsEncryptionReady] = useState(false)
  const [pin, setPin] = useState('')
  const [showPinPrompt, setShowPinPrompt] = useState(false)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  
  const webrtcRef = useRef<WebRTCConnection | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    initializeApp()
    return () => {
      cleanup()
    }
  }, [user])

  const initializeApp = async () => {
    try {
      // Initialize storage
      await storage.initialize()

      // Initialize encryption - try WebAuthn first, fallback to PIN
      const webauthnSuccess = await encryption.initializeWithWebAuthn()
      if (!webauthnSuccess) {
        setShowPinPrompt(true)
        return
      }
      setIsEncryptionReady(true)

      // Load messages
      await loadMessages()

      // Initialize WebRTC
      await initializeWebRTC()
    } catch (error) {
      console.error('Initialization error:', error)
    }
  }

  const handlePinSubmit = async () => {
    try {
      await encryption.initializeWithPIN(pin)
      setIsEncryptionReady(true)
      setShowPinPrompt(false)
      await loadMessages()
      await initializeWebRTC()
    } catch (error) {
      console.error('PIN initialization error:', error)
    }
  }

  const loadMessages = async () => {
    try {
      const storedMessages = await storage.getMessages(100)
      const decryptedMessages = await Promise.all(
        storedMessages.map(async (msg) => {
          const text = await encryption.decryptText(msg.content)
          return {
            id: msg.id,
            timestamp: msg.timestamp,
            sender: msg.sender_email,
            text,
            isOwn: msg.sender_email === user?.email,
          }
        })
      )
      setMessages(decryptedMessages.reverse())
    } catch (error) {
      console.error('Error loading messages:', error)
    }
  }

  const initializeWebRTC = async () => {
    if (!user?.email) return

    const peerEmail = config.allowedEmails.find(email => email !== user.email)
    if (!peerEmail) return

    const isInitiator = user.email < peerEmail // Deterministic initiator

    const signaling = new SignalingService(user.email, peerEmail)
    await signaling.initialize()

    webrtcRef.current = new WebRTCConnection(
      signaling,
      {
        onConnectionStateChange: (state) => {
          setConnectionState(state)
        },
        onDataChannelMessage: async (data) => {
          await handleIncomingMessage(new Uint8Array(data))
        },
        onTrack: (track, streams) => {
          if (streams[0]) {
            setRemoteStream(streams[0])
          }
        },
        onDataChannelOpen: () => {
          console.log('Data channel ready')
        },
      },
      isInitiator
    )

    await webrtcRef.current.initialize()
  }

  const handleIncomingMessage = async (data: Uint8Array) => {
    try {
      // Decrypt the message
      const decrypted = await encryption.decrypt(data)
      const text = new TextDecoder().decode(decrypted)
      
      const message: Message = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        sender: 'peer',
        text,
        isOwn: false,
      }

      // Save to storage
      await storage.saveMessage({
        id: message.id,
        timestamp: message.timestamp,
        sender_email: 'peer',
        message_type: 'text',
        content: data,
        search_text: text,
      })

      setMessages(prev => [...prev, message])
    } catch (error) {
      console.error('Error handling incoming message:', error)
    }
  }

  const sendMessage = async () => {
    if (!inputText.trim() || !webrtcRef.current?.isDataChannelOpen()) return

    try {
      const message: Message = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        sender: user?.email || '',
        text: inputText,
        isOwn: true,
      }

      // Encrypt the message
      const encrypted = await encryption.encryptText(inputText)

      // Send via WebRTC
      webrtcRef.current.sendData(encrypted.buffer)

      // Save to storage
      await storage.saveMessage({
        id: message.id,
        timestamp: message.timestamp,
        sender_email: user?.email || '',
        message_type: 'text',
        content: encrypted,
        search_text: inputText,
      })

      setMessages(prev => [...prev, message])
      setInputText('')
    } catch (error) {
      console.error('Error sending message:', error)
    }
  }

  const cleanup = () => {
    webrtcRef.current?.close()
    localStream?.getTracks().forEach(track => track.stop())
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  if (showPinPrompt) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full">
          <h2 className="text-2xl font-bold mb-4">Enter PIN</h2>
          <p className="text-gray-600 mb-4">
            Your device doesn't support biometric encryption. Please enter a PIN to encrypt your messages.
          </p>
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg mb-4"
            placeholder="Enter PIN"
            onKeyPress={(e) => e.key === 'Enter' && handlePinSubmit()}
          />
          <button
            onClick={handlePinSubmit}
            className="w-full bg-indigo-600 text-white rounded-lg py-2 hover:bg-indigo-700"
          >
            Continue
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-bold">
            {user?.email?.[0].toUpperCase()}
          </div>
          <div>
            <div className="font-semibold">{user?.email}</div>
            <div className="text-xs text-gray-500">
              {connectionState === 'connected' ? '🟢 Connected' : '🔴 Disconnected'}
            </div>
          </div>
        </div>
        <button
          onClick={() => signOut()}
          className="text-gray-600 hover:text-gray-900"
        >
          Sign Out
        </button>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.isOwn ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                msg.isOwn
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-gray-900'
              }`}
            >
              <div className="break-words">{msg.text}</div>
              <div
                className={`text-xs mt-1 ${
                  msg.isOwn ? 'text-indigo-200' : 'text-gray-500'
                }`}
              >
                {new Date(msg.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t px-4 py-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
            disabled={connectionState !== 'connected'}
          />
          <button
            onClick={sendMessage}
            disabled={!inputText.trim() || connectionState !== 'connected'}
            className="bg-indigo-600 text-white px-6 py-2 rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}

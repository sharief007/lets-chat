import { supabase, SignalingMessage } from '../auth/supabase'

export class SignalingService {
  private channel: any = null
  private userEmail: string = ''
  private peerEmail: string = ''
  private messageHandlers: Map<string, (payload: any) => void> = new Map()

  constructor(userEmail: string, peerEmail: string) {
    this.userEmail = userEmail
    this.peerEmail = peerEmail
  }

  async initialize() {
    // Always use Supabase for signaling (both dev and production)
    // Subscribe to realtime updates for messages addressed to this user
    this.channel = supabase
      .channel('signaling')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'signaling_messages',
          filter: `recipient_email=eq.${this.userEmail}`,
        },
        (payload) => {
          this.handleIncomingMessage(payload.new as SignalingMessage)
        }
      )
      .subscribe()

    // Clean up old messages
    await this.cleanupOldMessages()
  }

  private startDevModePolling() {
    // In dev mode, messages are stored in localStorage for cross-tab communication
    const pollInterval = setInterval(() => {
      const messages = this.getDevModeMessages()
      messages.forEach((msg) => {
        if (msg.recipient_email === this.userEmail) {
          this.handleIncomingMessage(msg)
          this.removeDevModeMessage(msg.id!)
        }
      })
    }, 500)

    // Store interval for cleanup
    ;(this as any).devModeInterval = pollInterval
  }

  private getDevModeMessages(): SignalingMessage[] {
    try {
      const stored = localStorage.getItem('dev_signaling_messages')
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  }

  private addDevModeMessage(msg: SignalingMessage) {
    const messages = this.getDevModeMessages()
    messages.push(msg)
    localStorage.setItem('dev_signaling_messages', JSON.stringify(messages))
  }

  private removeDevModeMessage(id: string) {
    const messages = this.getDevModeMessages().filter((m) => m.id !== id)
    localStorage.setItem('dev_signaling_messages', JSON.stringify(messages))
  }

  private handleIncomingMessage(message: SignalingMessage) {
    const handler = this.messageHandlers.get(message.message_type)
    if (handler) {
      try {
        const payload = JSON.parse(message.payload)
        handler(payload)
      } catch (error) {
        console.error('Error parsing signaling message:', error)
      }
    }
  }

  async sendOffer(offer: RTCSessionDescriptionInit) {
    await this.sendMessage('offer', offer)
  }

  async sendAnswer(answer: RTCSessionDescriptionInit) {
    await this.sendMessage('answer', answer)
  }

  async sendIceCandidate(candidate: RTCIceCandidate) {
    await this.sendMessage('ice-candidate', {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid,
      sdpMLineIndex: candidate.sdpMLineIndex,
    })
  }

  private async sendMessage(type: string, payload: any) {
    // Always use Supabase signaling (both dev and production)
    const { error } = await supabase.from('signaling_messages').insert({
      sender_email: this.userEmail,
      recipient_email: this.peerEmail,
      message_type: type,
      payload: JSON.stringify(payload),
    })

    if (error) {
      console.error('Error sending signaling message:', error)
      throw error
    }
  }

  onOffer(handler: (offer: RTCSessionDescriptionInit) => void) {
    this.messageHandlers.set('offer', handler)
  }

  onAnswer(handler: (answer: RTCSessionDescriptionInit) => void) {
    this.messageHandlers.set('answer', handler)
  }

  onIceCandidate(handler: (candidate: RTCIceCandidateInit) => void) {
    this.messageHandlers.set('ice-candidate', handler)
  }

  private async cleanupOldMessages() {
    // Clean up Supabase messages
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    await supabase
      .from('signaling_messages')
      .delete()
      .lt('created_at', oneHourAgo)
  }

  async disconnect() {
    if (this.channel) {
      await supabase.removeChannel(this.channel)
      this.channel = null
    }
    this.messageHandlers.clear()
  }
}

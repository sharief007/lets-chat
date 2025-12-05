import { SignalingService } from '../signaling/SignalingService'

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

export interface WebRTCCallbacks {
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void
  onDataChannelMessage?: (data: ArrayBuffer) => void
  onTrack?: (track: MediaStreamTrack, streams: MediaStream[]) => void
  onDataChannelOpen?: () => void
  onDataChannelClose?: () => void
}

export class WebRTCConnection {
  private pc: RTCPeerConnection | null = null
  private dataChannel: RTCDataChannel | null = null
  private signaling: SignalingService
  private callbacks: WebRTCCallbacks
  private isInitiator: boolean

  constructor(
    signalingService: SignalingService,
    callbacks: WebRTCCallbacks,
    isInitiator: boolean = false
  ) {
    this.signaling = signalingService
    this.callbacks = callbacks
    this.isInitiator = isInitiator
  }

  async initialize() {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })

    // Setup connection state handler
    this.pc.onconnectionstatechange = () => {
      if (this.pc && this.callbacks.onConnectionStateChange) {
        this.callbacks.onConnectionStateChange(this.pc.connectionState)
      }
    }

    // Setup ICE candidate handler
    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signaling.sendIceCandidate(event.candidate)
      }
    }

    // Setup incoming track handler (for audio/video)
    this.pc.ontrack = (event) => {
      if (this.callbacks.onTrack) {
        this.callbacks.onTrack(event.track, event.streams)
      }
    }

    // Setup signaling handlers
    this.signaling.onOffer(async (offer) => {
      await this.handleOffer(offer)
    })

    this.signaling.onAnswer(async (answer) => {
      await this.handleAnswer(answer)
    })

    this.signaling.onIceCandidate(async (candidate) => {
      await this.handleIceCandidate(candidate)
    })

    if (this.isInitiator) {
      // Create data channel if we're the initiator
      await this.createDataChannel()
      await this.createOffer()
    } else {
      // Setup handler for incoming data channel
      this.pc.ondatachannel = (event) => {
        this.setupDataChannel(event.channel)
      }
    }
  }

  private async createDataChannel() {
    if (!this.pc) return

    this.dataChannel = this.pc.createDataChannel('chat', {
      ordered: true,
    })

    this.setupDataChannel(this.dataChannel)
  }

  private setupDataChannel(channel: RTCDataChannel) {
    this.dataChannel = channel

    this.dataChannel.binaryType = 'arraybuffer'

    this.dataChannel.onopen = () => {
      console.log('Data channel opened')
      if (this.callbacks.onDataChannelOpen) {
        this.callbacks.onDataChannelOpen()
      }
    }

    this.dataChannel.onclose = () => {
      console.log('Data channel closed')
      if (this.callbacks.onDataChannelClose) {
        this.callbacks.onDataChannelClose()
      }
    }

    this.dataChannel.onmessage = (event) => {
      if (this.callbacks.onDataChannelMessage && event.data instanceof ArrayBuffer) {
        this.callbacks.onDataChannelMessage(event.data)
      }
    }
  }

  private async createOffer() {
    if (!this.pc) return

    const offer = await this.pc.createOffer()
    await this.pc.setLocalDescription(offer)
    await this.signaling.sendOffer(offer)
  }

  private async handleOffer(offer: RTCSessionDescriptionInit) {
    if (!this.pc) return

    await this.pc.setRemoteDescription(new RTCSessionDescription(offer))
    const answer = await this.pc.createAnswer()
    await this.pc.setLocalDescription(answer)
    await this.signaling.sendAnswer(answer)
  }

  private async handleAnswer(answer: RTCSessionDescriptionInit) {
    if (!this.pc) return

    await this.pc.setRemoteDescription(new RTCSessionDescription(answer))
  }

  private async handleIceCandidate(candidate: RTCIceCandidateInit) {
    if (!this.pc) return

    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate))
    } catch (error) {
      console.error('Error adding ICE candidate:', error)
    }
  }

  async addLocalStream(stream: MediaStream) {
    if (!this.pc) return

    stream.getTracks().forEach((track) => {
      this.pc!.addTrack(track, stream)
    })
  }

  sendData(data: ArrayBuffer) {
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      this.dataChannel.send(data)
    } else {
      console.error('Data channel is not open')
      throw new Error('Data channel is not open')
    }
  }

  getConnectionState(): RTCPeerConnectionState | null {
    return this.pc?.connectionState ?? null
  }

  isDataChannelOpen(): boolean {
    return this.dataChannel?.readyState === 'open'
  }

  async close() {
    if (this.dataChannel) {
      this.dataChannel.close()
      this.dataChannel = null
    }

    if (this.pc) {
      this.pc.close()
      this.pc = null
    }

    await this.signaling.disconnect()
  }
}

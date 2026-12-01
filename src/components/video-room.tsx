"use client"
import { useState, useEffect } from 'react'
import {
  RoomAudioRenderer,
  GridLayout,
  ParticipantTile,
  useTracks,
  TrackToggle,
  DisconnectButton,
  FocusLayout,
  CarouselLayout,
  useParticipants
} from '@livekit/components-react'
import { Track } from 'livekit-client'
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Users,
  Monitor,
  Maximize2,
  Grid3X3
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { RoomSession } from './room-session'


interface VideoRoomProps {
  chatId: string
}


type LayoutMode = 'grid' | 'speaker'

const MicToggleButton = () => {
  const tracks = useTracks([Track.Source.Microphone], { onlySubscribed: false })
  const isMuted = !tracks.some(t => !t.publication?.isMuted)

  return (
    <TrackToggle
      source={Track.Source.Microphone}
      className={cn(
        "w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-200",
        "bg-secondary hover:bg-secondary/80 text-secondary-foreground",
        "font-semibold relative overflow-hidden group"
      )}
      showIcon={false}
    >
      <div className="relative z-10 transition-transform duration-200 group-hover:scale-110">
        {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </div>
    </TrackToggle>
  )
}

const CameraToggleButton = () => {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false })
  const isCameraOff = !tracks.some(t => !t.publication?.isMuted)

  return (
    <TrackToggle
      source={Track.Source.Camera}
      className={cn(
        "w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-200",
        "bg-secondary hover:bg-secondary/80 text-secondary-foreground",
        "font-semibold relative overflow-hidden group"
      )}
      showIcon={false}
    >
      <div className="relative z-10 transition-transform duration-200 group-hover:scale-110">
        {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
      </div>
    </TrackToggle>
  )
}

const VideoRoomContent = () => {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('grid')
  const participants = useParticipants()
 
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )


  const screenShareTrack = tracks.find(t => t.source === Track.Source.ScreenShare)


  // Auto-switch to speaker view when someone shares screen
  useEffect(() => {
    if (screenShareTrack) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLayoutMode('speaker')
    }
  }, [screenShareTrack])


  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-background via-background to-muted/30">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-card/30 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          <span className="text-sm font-medium text-foreground">Video Call</span>
        </div>
       
        <div className="flex items-center gap-3">
          {/* Layout Toggle */}
          <div className="flex items-center bg-muted/50 rounded-lg p-1">
            <button
              onClick={() => setLayoutMode('grid')}
              className={cn(
                "p-1.5 rounded-md transition-all",
                layoutMode === 'grid'
                  ? "bg-background shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setLayoutMode('speaker')}
              className={cn(
                "p-1.5 rounded-md transition-all",
                layoutMode === 'speaker'
                  ? "bg-background shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
         
          <div className="flex items-center gap-2 text-muted-foreground">
            <Users className="w-4 h-4" />
            <span className="text-sm">{participants.length}</span>
          </div>
        </div>
      </div>


      {/* Video Grid */}
      <div className="flex-1 overflow-hidden p-2 sm:p-4">
        {layoutMode === 'grid' ? (
          <GridLayout
            tracks={tracks}
            className="h-full"
          >
            <ParticipantTile
              className={cn(
                "rounded-xl overflow-hidden border border-border/50",
                "bg-card/50 backdrop-blur-sm",
                "[&_[data-lk-participant-name]]:bg-background/80 [&_[data-lk-participant-name]]:backdrop-blur-sm",
                "[&_[data-lk-participant-name]]:px-3 [&_[data-lk-participant-name]]:py-1.5",
                "[&_[data-lk-participant-name]]:rounded-lg [&_[data-lk-participant-name]]:text-sm"
              )}
            />
          </GridLayout>
        ) : (
          <div className="h-full flex flex-col gap-2">
            {screenShareTrack ? (
              <FocusLayout
                trackRef={screenShareTrack}
                className="flex-1 rounded-xl overflow-hidden border border-border/50"
              />
            ) : (
              <GridLayout
                tracks={tracks.slice(0, 1)}
                className="flex-1"
              >
                <ParticipantTile
                  className={cn(
                    "rounded-xl overflow-hidden border border-border/50",
                    "bg-card/50 backdrop-blur-sm"
                  )}
                />
              </GridLayout>
            )}
           
            {/* Thumbnail carousel */}
            {tracks.length > 1 && (
              <CarouselLayout
                tracks={screenShareTrack ? tracks : tracks.slice(1)}
                className="h-24 sm:h-32"
              >
                <ParticipantTile
                  className={cn(
                    "rounded-lg overflow-hidden border border-border/50",
                    "bg-card/50 w-32 sm:w-40"
                  )}
                />
              </CarouselLayout>
            )}
          </div>
        )}
       
        {participants.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <Video className="w-16 h-16 mb-4 opacity-50" />
            <p className="text-lg">Waiting for others to join...</p>
          </div>
        )}
      </div>


      {/* Controls */}
      <div className="relative z-50 flex items-center justify-center gap-2 sm:gap-3 px-4 py-4 border-t border-border/50 bg-card/50 backdrop-blur-sm">
        <MicToggleButton />
       
        <CameraToggleButton />
       
        <TrackToggle
          source={Track.Source.ScreenShare}
          className={cn(
            "w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all",
            "bg-secondary hover:bg-secondary/80 text-secondary-foreground",
            "data-[lk-enabled=true]:bg-primary data-[lk-enabled=true]:text-primary-foreground"
          )}
          showIcon={false}
        >
          <Monitor className="w-5 h-5" />
        </TrackToggle>
       
        <DisconnectButton
          className={cn(
            "w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all",
            "bg-red-500 hover:bg-red-600 text-white"
          )}
        >
          <PhoneOff className="w-5 h-5" />
        </DisconnectButton>
      </div>
     
      <RoomAudioRenderer />
    </div>
  )
}

export default function VideoRoom({ chatId }: VideoRoomProps) {
  return (
    <RoomSession kind="channel" id={chatId} audio video={true}>
      <VideoRoomContent />
    </RoomSession>
  )
}

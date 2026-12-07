// Material Design Icons (@mdi/js), the same set as the other apps of arcd_kit. Size comes from className.
import {
  mdiAccessPoint,
  mdiAlertCircleOutline,
  mdiArrowDownCircleOutline,
  mdiBookshelf,
  mdiCheck,
  mdiClose,
  mdiCloudCheckOutline,
  mdiCloudOutline,
  mdiCloudUploadOutline,
  mdiGuitarPickOutline,
  mdiHeartOutline,
  mdiHomeVariantOutline,
  mdiMagnify,
  mdiMusicNote,
  mdiPause,
  mdiPlay,
  mdiPlaylistMusic,
  mdiPlus,
  mdiShuffleVariant,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiTrashCanOutline,
  mdiTrayArrowDown,
  mdiVolumeHigh,
  mdiVolumeOff
} from '@mdi/js'

type P = { className?: string }

function icon(path: string) {
  return function Icon({ className = 'h-5 w-5' }: P): React.JSX.Element {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    )
  }
}

export const PlayIcon = icon(mdiPlay)
export const PauseIcon = icon(mdiPause)
export const NextIcon = icon(mdiSkipNext)
export const PrevIcon = icon(mdiSkipPrevious)
export const ShuffleIcon = icon(mdiShuffleVariant)
export const SearchIcon = icon(mdiMagnify)
export const HomeIcon = icon(mdiHomeVariantOutline)
export const PlusIcon = icon(mdiPlus)
export const LibraryIcon = icon(mdiBookshelf)
export const CloudIcon = icon(mdiCloudOutline)
export const CloudCheckIcon = icon(mdiCloudCheckOutline)
export const UploadIcon = icon(mdiCloudUploadOutline)
export const DownloadIcon = icon(mdiArrowDownCircleOutline)
export const ImportIcon = icon(mdiTrayArrowDown)
export const AlertIcon = icon(mdiAlertCircleOutline)
export const CheckIcon = icon(mdiCheck)
export const HeartIcon = icon(mdiHeartOutline)
export const MusicIcon = icon(mdiMusicNote)
export const VolumeIcon = icon(mdiVolumeHigh)
export const MuteIcon = icon(mdiVolumeOff)
export const ListIcon = icon(mdiPlaylistMusic)
export const RadioIcon = icon(mdiAccessPoint)
export const CloseIcon = icon(mdiClose)
/** Velody (the practice app): a guitar pick. */
export const VelodyIcon = icon(mdiGuitarPickOutline)
export const TrashIcon = icon(mdiTrashCanOutline)

/** Three bouncing bars: "this song is playing". */
export function Equalizer({ active }: { active: boolean }): React.JSX.Element {
  return (
    <span className={`eq ${active ? '' : 'eq-paused'}`} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )
}

/** The app logo: the icon's gradient square with a V. */
export function Logo({ className = 'h-8 w-8' }: P): React.JSX.Element {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="vibes-logo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--accent)' }} />
          <stop offset="1" style={{ stopColor: 'var(--primary)' }} />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="110" fill="url(#vibes-logo)" />
      <path d="M150 150h70l36 140 36-140h70l-72 220h-68z" fill="#fff" />
    </svg>
  )
}

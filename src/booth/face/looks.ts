// What you can wear in the booth. Big eyes go with any one accessory.

export type Accessory = 'cat' | 'hearts' | 'crown'
export type LookItem = 'eyes' | Accessory

export interface Look {
  eyes: boolean
  accessory: Accessory | null
}

export const NO_LOOK: Look = { eyes: false, accessory: null }

export const LOOK_ITEMS: { id: LookItem; label: string }[] = [
  { id: 'eyes', label: 'big eyes' },
  { id: 'cat', label: 'cat' },
  { id: 'hearts', label: 'hearts' },
  { id: 'crown', label: 'crown' },
]

export const isWearing = (look: Look, item: LookItem) => (item === 'eyes' ? look.eyes : look.accessory === item)
export const isBare = (look: Look) => !look.eyes && !look.accessory

export function putOn(look: Look, item: LookItem): Look {
  return item === 'eyes' ? { ...look, eyes: true } : { ...look, accessory: item }
}

export function takeOff(look: Look, item: LookItem): Look {
  if (item === 'eyes') return { ...look, eyes: false }
  return look.accessory === item ? { ...look, accessory: null } : look
}

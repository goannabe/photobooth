// What you can wear in the booth: one kind of eyes plus any one accessory, or
// the cat, which replaces the whole head and so goes with nothing else.

export type Eyes = 'big' | 'googly'
export type Accessory = 'glasses' | 'hearts' | 'crown' | 'cat'
export type LookItem = Eyes | Accessory

export interface Look {
  eyes: Eyes | null
  accessory: Accessory | null
}

export const NO_LOOK: Look = { eyes: null, accessory: null }

export const LOOK_ITEMS: { id: LookItem; label: string }[] = [
  { id: 'big', label: 'big eyes' },
  { id: 'googly', label: 'googly' },
  { id: 'glasses', label: 'glasses' },
  { id: 'hearts', label: 'hearts' },
  { id: 'crown', label: 'crown' },
  { id: 'cat', label: 'cat' },
]

const isEyes = (item: LookItem): item is Eyes => item === 'big' || item === 'googly'

export const isWearing = (look: Look, item: LookItem) => look.eyes === item || look.accessory === item
export const isBare = (look: Look) => !look.eyes && !look.accessory

export function putOn(look: Look, item: LookItem): Look {
  if (item === 'cat') return { eyes: null, accessory: 'cat' }
  if (!isEyes(item)) return { ...look, accessory: item }
  return { eyes: item, accessory: look.accessory === 'cat' ? null : look.accessory }
}

export function takeOff(look: Look, item: LookItem): Look {
  if (!isWearing(look, item)) return look
  return isEyes(item) ? { ...look, eyes: null } : { ...look, accessory: null }
}

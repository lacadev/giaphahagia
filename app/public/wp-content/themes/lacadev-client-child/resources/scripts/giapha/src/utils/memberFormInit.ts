import { Gender, Person } from '@/types'

export interface MemberFormInitialValues {
  fullName: string
  otherNames: string
  gender: Gender
  birthYear: number | ''
  birthMonth: number | ''
  birthDay: number | ''
  birthTime: string
  deathYear: number | ''
  deathMonth: number | ''
  deathDay: number | ''
  deathTime: string
  deathLunarYear: number | ''
  deathLunarMonth: number | ''
  deathLunarDay: number | ''
  isDeceased: boolean
  burialPlace: string
  graveArea: string
  graveRow: string
  graveNumber: string
  graveLat: string
  graveLng: string
  isInLaw: boolean
  birthOrder: number | ''
  note: string
  phoneNumber: string
  occupation: string
  currentResidence: string
  residenceStreet: string
  residenceOldWardCode: string
  residenceNewWardCode: string
}

// Single source for every default/lookup when seeding the member form state.
export function getMemberFormInitialValues(
  initialData?: Person
): MemberFormInitialValues {
  return {
    fullName: initialData?.full_name || '',
    otherNames: initialData?.other_names || '',
    gender: initialData?.gender || 'male',
    birthYear: initialData?.birth_year || '',
    birthMonth: initialData?.birth_month || '',
    birthDay: initialData?.birth_day || '',
    birthTime: initialData?.birth_time
      ? initialData.birth_time.slice(0, 5)
      : '',
    deathYear: initialData?.death_year || '',
    deathMonth: initialData?.death_month || '',
    deathDay: initialData?.death_day || '',
    deathTime: initialData?.death_time
      ? initialData.death_time.slice(0, 5)
      : '',
    deathLunarYear: initialData?.death_lunar_year || '',
    deathLunarMonth: initialData?.death_lunar_month || '',
    deathLunarDay: initialData?.death_lunar_day || '',
    isDeceased: initialData?.is_deceased || false,
    burialPlace: initialData?.burial_place ?? '',
    graveArea: initialData?.grave_area ?? '',
    graveRow: initialData?.grave_row ?? '',
    graveNumber: initialData?.grave_number ?? '',
    graveLat:
      typeof initialData?.grave_lat === 'number'
        ? String(initialData.grave_lat)
        : '',
    graveLng:
      typeof initialData?.grave_lng === 'number'
        ? String(initialData.grave_lng)
        : '',
    isInLaw: initialData?.is_in_law || false,
    birthOrder: initialData?.birth_order || '',
    note: initialData?.note || '',
    phoneNumber: initialData?.phone_number ?? '',
    occupation: initialData?.occupation ?? '',
    currentResidence: initialData?.current_residence ?? '',
    residenceStreet: initialData?.residence_street ?? '',
    residenceOldWardCode: initialData?.residence_old_ward_code ?? '',
    residenceNewWardCode: initialData?.residence_new_ward_code ?? ''
  }
}

export function toNumberOrEmpty(value: string): number | '' {
  return value ? Number(value) : ''
}

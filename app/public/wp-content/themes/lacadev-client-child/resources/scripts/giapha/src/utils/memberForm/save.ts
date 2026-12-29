import { ApiError } from '@/lib/api/client'
import {
  createPerson,
  deletePersonAvatar,
  deletePersonGravePhoto,
  updatePerson,
  uploadPersonAvatar,
  uploadPersonGravePhoto,
  uploadPersonGravePhotos
} from '@/lib/api/endpoints'
import type { Person, Relationship } from '@/types'
import { readImageType } from '@/utils/imageUpload'
import {
  errorMessage,
  InvalidAvatarError,
  LaterStepError
} from '@/utils/memberForm/errors'
import type {
  SaveMemberOptions,
  SaveMemberResult
} from '@/utils/memberForm/types'
import {
  buildPersonData,
  type MemberFormFields
} from '@/utils/memberFormHelpers'
import { addRelationshipWithTargetSync } from '@/utils/relationshipMutations'
import {
  relationshipErrorKey,
  RelationshipValidationError
} from '@/utils/relationshipValidation'
import { syncGenerations } from '@/utils/syncGenerations'
import { PersonChangedError, PersonNotUpdatedError } from '@/utils/writeErrors'

export async function saveMember(
  options: SaveMemberOptions
): Promise<SaveMemberResult> {
  const {
    persons,
    relationships,
    t,
    isEditing,
    initialData,
    fields,
    draftRelationships = [],
    deathValues,
    avatarFile,
    removeExistingAvatar,
    gravePhotoFile = null,
    gravePhotoFiles = [],
    removeGravePhoto = false,
    isAdmin,
    privateLoaded = true,
    privateFields
  } = options

  const fullFields: MemberFormFields = {
    ...fields,
    deathYear: deathValues.year,
    deathMonth: deathValues.month,
    deathDay: deathValues.day,
    deathLunarYear: deathValues.lunarYear,
    deathLunarMonth: deathValues.lunarMonth,
    deathLunarDay: deathValues.lunarDay
  }

  const avatarType = avatarFile ? await readImageType(avatarFile) : null
  if (avatarFile && !avatarType) throw new InvalidAvatarError()

  const basePayload: Record<string, unknown> = {
    ...buildPersonData(fullFields, null, Boolean(initialData?.burial_place))
  }
  delete basePayload.avatar_url

  if (isAdmin && privateLoaded) {
    basePayload.phone_number = privateFields.phoneNumber?.trim() || null
    basePayload.occupation = privateFields.occupation?.trim() || null
    basePayload.current_residence =
      privateFields.currentResidence?.trim() || null
    if (privateFields.residenceStreet !== undefined) {
      basePayload.residence_street =
        privateFields.residenceStreet?.trim() || null
    }
    if (privateFields.residenceOldWardCode !== undefined) {
      basePayload.residence_old_ward_code =
        privateFields.residenceOldWardCode?.trim() || null
    }
    if (privateFields.residenceNewWardCode !== undefined) {
      basePayload.residence_new_ward_code =
        privateFields.residenceNewWardCode?.trim() || null
    }
  }

  let currentPersonId = initialData?.id
  let createdPerson: Person | undefined
  let savedUpdatedAt: string | undefined
  const warnings: string[] = []
  const isNew = !isEditing || !currentPersonId

  // Khi chỉnh sửa, giữ nguyên đời đã tự tính (không gửi generation từ form).
  if (!isNew) {
    delete basePayload.generation
  }

  const fail = (err: unknown) => {
    if (!isNew) throw new LaterStepError(err, savedUpdatedAt)
    warnings.push(errorMessage(err))
  }

  // 1. Create or update person (with private fields in 1 atomic transaction on server)
  if (isNew) {
    try {
      const created = await createPerson(basePayload)
      currentPersonId = created.id
      createdPerson = created
      savedUpdatedAt = created.updated_at
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        throw new PersonNotUpdatedError()
      }
      throw err
    }
  } else {
    try {
      if (initialData?.updated_at) {
        basePayload.expected_updated_at = initialData.updated_at
      }
      const updated = await updatePerson(currentPersonId!, basePayload)
      savedUpdatedAt = updated.updated_at
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'giapha_conflict') {
          throw new PersonChangedError()
        }
        if (err.status === 403 || err.status === 404) {
          throw new PersonNotUpdatedError()
        }
      }
      throw err
    }
  }

  // 2. Upload new avatar or remove existing avatar via MediaStorage endpoints
  if (avatarFile && avatarType && currentPersonId) {
    try {
      const withAvatar = await uploadPersonAvatar(currentPersonId, avatarFile)
      savedUpdatedAt = withAvatar.updated_at
      if (createdPerson) createdPerson = withAvatar
    } catch (err) {
      fail(err)
    }
  } else if (
    removeExistingAvatar &&
    initialData?.avatar_url &&
    currentPersonId
  ) {
    try {
      const cleared = await deletePersonAvatar(currentPersonId)
      savedUpdatedAt = cleared.updated_at
    } catch (err) {
      fail(err)
    }
  }

  // 2b. Upload or remove grave photo(s)
  if (gravePhotoFiles.length > 0 && currentPersonId && fields.isDeceased) {
    try {
      const res = await uploadPersonGravePhotos(
        currentPersonId,
        gravePhotoFiles
      )
      savedUpdatedAt = res.updated_at ?? savedUpdatedAt
      if (createdPerson) {
        createdPerson = {
          ...createdPerson,
          grave_photo_url: res.grave_photo_url,
          grave_photo_count: res.grave_photo_count,
          updated_at: savedUpdatedAt ?? createdPerson.updated_at
        }
      }
    } catch (err) {
      fail(err)
    }
  } else if (gravePhotoFile && currentPersonId && fields.isDeceased) {
    try {
      const withGrave = await uploadPersonGravePhoto(
        currentPersonId,
        gravePhotoFile
      )
      savedUpdatedAt = withGrave.updated_at
      if (createdPerson) createdPerson = withGrave
    } catch (err) {
      fail(err)
    }
  } else if (
    removeGravePhoto &&
    initialData?.grave_photo_url &&
    currentPersonId
  ) {
    try {
      const clearedGrave = await deletePersonGravePhoto(currentPersonId)
      savedUpdatedAt = clearedGrave.updated_at
    } catch (err) {
      fail(err)
    }
  }

  // 3. Tạo các quan hệ được chọn trên form thêm mới và đồng bộ "Đời thứ" tự động.
  let generationUpdateError: string | null = null
  if (isNew && createdPerson && currentPersonId) {
    const nextPersons: Person[] = [...persons, createdPerson]
    const nextRels: Relationship[] = [...relationships]

    for (const rel of draftRelationships) {
      const targetName =
        persons.find((p) => p.id === rel.targetId)?.full_name ?? ''
      try {
        const { createdRelationship, createdRelationships, targetUpdateError } =
          await addRelationshipWithTargetSync(nextPersons, nextRels, {
            personId: currentPersonId,
            selectedTargetId: rel.targetId,
            direction: rel.direction,
            relType: rel.relType,
            note: rel.note ?? '',
            status: rel.status,
            endedYear: rel.endedYear,
            childKind: rel.childKind,
            otherParentId: rel.otherParentId,
            otherParentUnknown: rel.otherParentUnknown,
            person: createdPerson,
            acceptWarnings: true
          })
        if (createdRelationships && createdRelationships.length > 0) {
          nextRels.push(...createdRelationships)
        } else if (createdRelationship) {
          nextRels.push(createdRelationship)
        }
        if (targetUpdateError) {
          warnings.push(
            t('memberFormRelationshipRowError', {
              name: targetName,
              error:
                targetUpdateError instanceof PersonNotUpdatedError
                  ? t('personNotUpdatedShort')
                  : targetUpdateError
            })
          )
        }
      } catch (err) {
        const msg =
          err instanceof RelationshipValidationError
            ? t(relationshipErrorKey(err.code))
            : errorMessage(err)
        warnings.push(
          t('memberFormRelationshipRowError', {
            name: targetName,
            error: msg
          })
        )
      }
    }

    const syncRes = await syncGenerations(nextPersons, nextRels)
    if (!syncRes.ok) {
      generationUpdateError = syncRes.error
    }
  }

  return {
    personId: currentPersonId,
    generationUpdateError,
    warnings,
    savedUpdatedAt,
    createdPerson: createdPerson && {
      ...createdPerson,
      updated_at: savedUpdatedAt ?? createdPerson.updated_at
    }
  }
}

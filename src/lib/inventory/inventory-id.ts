export type InventoryVertical = 'flight'

export class InventoryIdValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InventoryIdValidationError'
  }
}

export type BuildFlightInventoryIdInput = {
  carrier?: string
  airlineCode?: string
  flightNumber: string | number
  departDate: string
  origin?: string
  originCode?: string
  destination?: string
  destinationCode?: string
}

export type FlightInventoryIdInput = BuildFlightInventoryIdInput

type ParsedInventoryBase<TVertical extends InventoryVertical> = {
  vertical: TVertical
  raw: string
  inventoryId: string
}

export type ParsedFlightInventoryId = ParsedInventoryBase<'flight'> & {
  carrier: string
  airlineCode: string
  flightNumber: string
  departDate: string
  origin: string
  originCode: string
  destination: string
  destinationCode: string
}

export type ParsedInventoryId = ParsedFlightInventoryId

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2})([:\-])(\d{2})(?:(:\d{2})(?:\.\d{1,3})?)?$/

const toDisplayValue = (value: unknown) =>
  typeof value === 'string' ? JSON.stringify(value) : String(value)

const failValidation = (message: string): never => {
  throw new InventoryIdValidationError(message)
}

const requireValue = (value: unknown, fieldName: string) => {
  const text = String(value ?? '').trim()
  if (!text) {
    failValidation(`${fieldName} is required.`)
  }

  return text
}

const selectRequiredAlias = (
  fieldName: string,
  options: Array<string | number | null | undefined>,
): string => {
  for (const option of options) {
    const text = String(option ?? '').trim()
    if (text) return text
  }

  return failValidation(`${fieldName} is required.`)
}

const normalizeSlugSource = (value: string, fieldName: string) => {
  const normalized = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  const slug = normalized
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/g, ' ')
    .replace(/[_\s-]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  if (!slug) {
    failValidation(`${fieldName} must contain at least one alphanumeric character.`)
  }

  return slug
}

const normalizeUpperToken = (value: string, fieldName: string) => {
  const normalized = value
    .trim()
    .toUpperCase()
    .replace(/[_\s-]+/g, '')
    .replace(/[^A-Z0-9]/g, '')

  if (!normalized) {
    failValidation(`${fieldName} must contain at least one alphanumeric character.`)
  }

  return normalized
}

const isValidDateParts = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const validateHourMinute = (hour: number, minute: number, fieldName: string) => {
  if (hour < 0 || hour > 23) {
    failValidation(`${fieldName} hour must be between 00 and 23.`)
  }

  if (minute < 0 || minute > 59) {
    failValidation(`${fieldName} minute must be between 00 and 59.`)
  }
}

export const normalizeInventoryToken = (value: string | number, fieldName = 'inventory token') =>
  normalizeSlugSource(requireValue(value, fieldName), fieldName)

export const normalizeProviderNameToken = (
  value: string | number,
  fieldName = 'provider',
) => normalizeInventoryToken(value, fieldName)

export const normalizeAirportCode = (value: string, fieldName = 'airport code') =>
  normalizeUpperToken(requireValue(value, fieldName), fieldName)

export const normalizeCarrierCode = (value: string, fieldName = 'carrier') =>
  normalizeUpperToken(requireValue(value, fieldName), fieldName)

export const normalizeFlightNumber = (
  value: string | number,
  fieldName = 'flight number',
) => {
  const normalized = requireValue(value, fieldName)
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9]/g, '')

  if (!normalized) {
    failValidation(`${fieldName} must contain at least one alphanumeric character.`)
  }

  return normalized
}

export const normalizeDatePart = (value: string, fieldName = 'date') => {
  const text = requireValue(value, fieldName)
  const match = ISO_DATE_PATTERN.exec(text)
  if (!match) {
    failValidation(`${fieldName} must be an ISO date in YYYY-MM-DD format.`)
  }

  const [, yearText, monthText, dayText] = match as RegExpExecArray
  const year = Number.parseInt(yearText, 10)
  const month = Number.parseInt(monthText, 10)
  const day = Number.parseInt(dayText, 10)

  if (!isValidDateParts(year, month, day)) {
    failValidation(`${fieldName} must be a valid calendar date.`)
  }

  return `${yearText}-${monthText}-${dayText}`
}

export const normalizeDateTimePart = (value: string, fieldName = 'datetime') => {
  const text = requireValue(value, fieldName)
  const match = ISO_DATETIME_PATTERN.exec(text)
  if (!match) {
    failValidation(
      `${fieldName} must be an ISO-like datetime in YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH-mm format.`,
    )
  }

  const [, yearText, monthText, dayText, hourText, , minuteText, secondsText] =
    match as RegExpExecArray
  const year = Number.parseInt(yearText, 10)
  const month = Number.parseInt(monthText, 10)
  const day = Number.parseInt(dayText, 10)
  const hour = Number.parseInt(hourText, 10)
  const minute = Number.parseInt(minuteText, 10)

  if (!isValidDateParts(year, month, day)) {
    failValidation(`${fieldName} must contain a valid calendar date.`)
  }

  validateHourMinute(hour, minute, fieldName)

  if (secondsText && secondsText !== ':00') {
    failValidation(
      `${fieldName} must not include non-zero seconds because canonical inventory IDs store minute precision only.`,
    )
  }

  return `${yearText}-${monthText}-${dayText}T${hourText}-${minuteText}`
}

const buildParsedBase = <TVertical extends InventoryVertical>(
  vertical: TVertical,
  raw: string,
): ParsedInventoryBase<TVertical> => ({
  vertical,
  raw,
  inventoryId: raw,
})

const validateCanonicalSegment = (
  rawSegment: string,
  normalize: (value: string) => string,
  fieldName: string,
) => {
  const canonical = normalize(rawSegment)
  if (canonical !== rawSegment) {
    failValidation(`${fieldName} segment is not canonical: ${toDisplayValue(rawSegment)}.`)
  }

  return rawSegment
}

const parseFlightInventoryId = (raw: string, segments: string[]): ParsedFlightInventoryId | null => {
  if (segments.length !== 6) return null

  try {
    const [, rawCarrier, rawFlightNumber, rawDepartDate, rawOrigin, rawDestination] = segments
    const carrier = validateCanonicalSegment(
      rawCarrier,
      (value) => normalizeCarrierCode(value, 'carrier'),
      'carrier',
    )
    const flightNumber = validateCanonicalSegment(
      rawFlightNumber,
      (value) => normalizeFlightNumber(value, 'flight number'),
      'flight number',
    )
    const departDate = validateCanonicalSegment(
      rawDepartDate,
      (value) => normalizeDatePart(value, 'depart date'),
      'depart date',
    )
    const origin = validateCanonicalSegment(
      rawOrigin,
      (value) => normalizeAirportCode(value, 'origin'),
      'origin',
    )
    const destination = validateCanonicalSegment(
      rawDestination,
      (value) => normalizeAirportCode(value, 'destination'),
      'destination',
    )

    return {
      ...buildParsedBase('flight', raw),
      carrier,
      airlineCode: carrier,
      flightNumber,
      departDate,
      origin,
      originCode: origin,
      destination,
      destinationCode: destination,
    }
  } catch (error) {
    if (error instanceof InventoryIdValidationError) {
      return null
    }

    throw error
  }
}

export const buildFlightInventoryId = (input: BuildFlightInventoryIdInput) => {
  const carrier = normalizeCarrierCode(
    selectRequiredAlias('carrier', [input.carrier, input.airlineCode]),
  )
  const flightNumber = normalizeFlightNumber(input.flightNumber)
  const departDate = normalizeDatePart(input.departDate, 'depart date')
  const origin = normalizeAirportCode(
    selectRequiredAlias('origin', [input.origin, input.originCode]),
    'origin',
  )
  const destination = normalizeAirportCode(
    selectRequiredAlias('destination', [input.destination, input.destinationCode]),
    'destination',
  )

  return ['flight', carrier, flightNumber, departDate, origin, destination].join(':')
}

export const parseInventoryId = (value: string | null | undefined): ParsedInventoryId | null => {
  const raw = String(value ?? '').trim()
  if (!raw || /\s/.test(raw)) {
    return null
  }

  const segments = raw.split(':')
  const vertical = segments[0]

  if (vertical === 'flight') {
    return parseFlightInventoryId(raw, segments)
  }

  return null
}

export const isInventoryId = (value: unknown): value is string =>
  typeof value === 'string' && parseInventoryId(value) !== null

import SparkMD5 from 'spark-md5'

const PROJECT_EX_ID = '6oZnxYOYZjm'
const ENDPOINT = `https://villa.momen.app/zero/${PROJECT_EX_ID}/api/graphql-v2`

// Action flows built in the Momen backend. versionId 0 = latest published.
export const FLOWS = {
  createRequest: 'f8bc56a5-80ef-435e-99eb-3bad9586b8c8',
  estimatePrice: 'fcb19f7c-a3b2-4943-8d1a-37f7e0f7bc32', // async
  bookPickup: '2337598b-4c9d-4e16-b095-6b2938a7d4e7',
  decide: '51d7a190-3ef2-44b6-874e-9fd175cdc4cf',
}

export const TIME_SLOTS = ['10-11', '11-12', '12-1', '1-2', '2-3', '3-4', '4-5', '5-6', '6-7']

export const STAFF_ROLE = 'BayHaul Staff'

const TOKEN_KEY = 'bayhaul.token'
const ACCOUNT_KEY = 'bayhaul.account'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getAccount() {
  const raw = localStorage.getItem(ACCOUNT_KEY)
  return raw ? JSON.parse(raw) : null
}

export function isStaff() {
  const account = getAccount()
  return !!account?.permissionRoles?.includes(STAFF_ROLE)
}

function saveSession(account, token) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(ACCOUNT_KEY)
}

async function gql(query, variables) {
  const token = getToken()
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  })
  const body = await res.json()
  if (body.errors?.length) {
    const first = body.errors[0]
    const err = new Error(first.message || 'Request failed')
    err.code = first.errorCode
    throw err
  }
  return body.data
}

// ---------------------------------------------------------------- auth

export async function authenticate(username, password, register) {
  const data = await gql(
    `mutation Auth($u: String!, $p: String!, $r: Boolean!) {
       authenticateWithUsername(username: $u, password: $p, register: $r) {
         account { id permissionRoles username }
         jwt { token }
       }
     }`,
    { u: username, p: password, r: register }
  )
  const result = data.authenticateWithUsername
  saveSession(result.account, result.jwt.token)
  return result.account
}

// ------------------------------------------------------------ requests

const REQUEST_FIELDS = `
  id
  status
  description
  price_usd
  detected_items
  pickup_address
  pickup_date
  time_slot
  driving_distance_miles
  driving_duration_minutes
  staff_note
  created_at
  photo { url }
`

export async function listMyRequests() {
  const data = await gql(
    `query { removal_request(order_by: { id: desc }) { ${REQUEST_FIELDS} } }`
  )
  return data.removal_request
}

export async function listAllRequests() {
  const data = await gql(
    `query {
       removal_request(order_by: { id: desc }) {
         ${REQUEST_FIELDS}
         customer { id username fz_phone_number }
       }
     }`
  )
  return data.removal_request
}

export async function getRequest(id) {
  const data = await gql(
    `query Q($id: bigint!) {
       removal_request(where: { id: { _eq: $id } }) {
         ${REQUEST_FIELDS}
         customer { id username fz_phone_number }
       }
     }`,
    { id: String(id) }
  )
  return data.removal_request[0] || null
}

// -------------------------------------------------------- action flows

async function invokeFlow(actionFlowId, args) {
  const data = await gql(
    `mutation Invoke($args: Json!) {
       fz_invoke_action_flow(actionFlowId: "${actionFlowId}", versionId: 0, args: $args)
     }`,
    { args }
  )
  return data.fz_invoke_action_flow
}

async function createFlowTask(actionFlowId, args) {
  const data = await gql(
    `mutation Task($args: Json!) {
       fz_create_action_flow_task(actionFlowId: "${actionFlowId}", versionId: 0, args: $args)
     }`,
    { args }
  )
  return data.fz_create_action_flow_task
}

export async function createRequest({ description, photoId }) {
  const out = await invokeFlow(FLOWS.createRequest, { description, photo: photoId })
  return out.request_id
}

// The estimate flow is asynchronous (it runs an AI agent), so the task returns
// immediately and the result lands on the row a few seconds later. Poll the row
// rather than opening a websocket subscription.
export async function estimatePrice(requestId, { onTick } = {}) {
  await createFlowTask(FLOWS.estimatePrice, { request_id: requestId })
  for (let attempt = 0; attempt < 45; attempt++) {
    await new Promise((r) => setTimeout(r, 2000))
    const row = await getRequest(requestId)
    if (row?.price_usd != null) return row
    onTick?.(attempt)
  }
  throw new Error('The estimate is taking longer than usual. Refresh in a moment.')
}

export async function bookPickup({ requestId, date, slot, address, latitude, longitude }) {
  return invokeFlow(FLOWS.bookPickup, {
    request_id: requestId,
    pickup_date: date,
    time_slot: slot,
    pickup_address: address,
    pickup_latitude: latitude,
    pickup_longitude: longitude,
  })
}

export async function decideRequest({ requestId, decision, staffNote }) {
  return invokeFlow(FLOWS.decide, {
    request_id: requestId,
    decision,
    staff_note: staffNote || '',
  })
}

// ------------------------------------------------------- photo upload

function readAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsArrayBuffer(file)
  })
}

const SUFFIX_BY_TYPE = {
  'image/jpeg': 'JPEG',
  'image/jpg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'image/gif': 'GIF',
}

// Momen stores binaries in object storage: ask for a presigned URL keyed by the
// file's MD5, PUT the bytes there, then keep the returned id. crypto.subtle has
// no MD5, hence spark-md5.
export async function uploadPhoto(file) {
  const suffix = SUFFIX_BY_TYPE[file.type]
  if (!suffix) throw new Error('Please upload a JPEG, PNG, WEBP or GIF photo.')

  const buffer = await readAsArrayBuffer(file)
  // `true` returns the raw 128-bit digest as a binary string, which is exactly
  // what the backend wants base64-encoded (not the hex form).
  const md5Base64 = btoa(SparkMD5.ArrayBuffer.hash(buffer, true))

  const data = await gql(
    `mutation Presign($md5: String!, $suffix: MediaFormat!) {
       imagePresignedUrl(imgMd5Base64: $md5, imageSuffix: $suffix, acl: PRIVATE) {
         imageId uploadUrl uploadHeaders
       }
     }`,
    { md5: md5Base64, suffix }
  )
  const { imageId, uploadUrl, uploadHeaders } = data.imagePresignedUrl

  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: uploadHeaders,
    body: file,
  })
  if (!res.ok) throw new Error('Photo upload failed. Please try again.')
  return imageId
}

// --------------------------------------------------------- geocoding

// Nominatim runs in the browser, not on the backend: the Book Pickup action
// takes coordinates as input, so the address the customer types has to be
// resolved here first. Nominatim rejects requests without a descriptive UA.
export async function geocodeAddress(address) {
  const url =
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
    encodeURIComponent(address)
  const res = await fetch(url, {
    headers: { 'User-Agent': 'BayHaulJunkRemoval/2.0 (demo; contact hello@momen.app)' },
  })
  if (!res.ok) throw new Error('Could not look up that address. Try again in a moment.')
  const hits = await res.json()
  if (!hits.length) {
    throw new Error("We couldn't find that address. Try adding the city and ZIP code.")
  }
  return {
    latitude: Number(hits[0].lat),
    longitude: Number(hits[0].lon),
    matched: hits[0].display_name,
  }
}

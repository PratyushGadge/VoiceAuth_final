export const FIELDS = [
  {
    key: 'agent_name',
    label: 'Delivery agent name',
    placeholder: 'e.g. Ravi Kumar',
    aliases: ['agent_name', 'delivery_agent_name', 'delivery_agent', 'agent', 'name', 'person_name', 'delivery_person'],
  },
  {
    key: 'agent_mobile',
    label: 'Agent mobile number',
    placeholder: '10-digit mobile number',
    inputMode: 'tel',
    aliases: ['agent_mobile', 'mobile', 'mobile_number', 'phone', 'phone_number', 'contact', 'contact_number', 'agent_phone'],
  },
  {
    key: 'student_name',
    label: 'Student name',
    placeholder: 'Who the order is for',
    aliases: ['student_name', 'student', 'recipient', 'recipient_name', 'customer', 'customer_name'],
  },
  {
    key: 'app',
    label: 'App',
    placeholder: 'e.g. Swiggy',
    suggestions: ['Swiggy', 'Zomato', 'Blinkit', 'Zepto', 'Amazon', 'Flipkart', 'Swiggy Instamart', 'BigBasket', 'Dunzo'],
    aliases: ['app', 'delivery_app', 'platform', 'company', 'service', 'app_name'],
  },
  {
    key: 'app_order_id',
    label: 'Order ID',
    placeholder: 'Order number shown in the app',
    aliases: ['app_order_id', 'order_id', 'order_number', 'order_no', 'orderid', 'order'],
  },
  {
    key: 'hostel',
    label: 'Hostel',
    placeholder: 'e.g. Hostel 12',
    suggestions: [...Array.from({ length: 21 }, (_, i) => `Hostel ${i + 1}`), 'Tansa House'],
    aliases: ['hostel', 'hostel_name', 'hostel_number', 'drop_off_point', 'drop_off', 'destination', 'location'],
  },
  {
    key: 'aadhaar_number',
    label: 'Agent Aadhaar number',
    placeholder: '12-digit Aadhaar number',
    inputMode: 'numeric',
    aliases: ['aadhaar_number', 'aadhaar', 'aadhar', 'aadhar_number', 'aadhaar_no', 'uid', 'uidai'],
  },
]

export const emptyDetails = () => Object.fromEntries(FIELDS.map((f) => [f.key, '']))

const norm = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '')

function flatten(result) {
  const source = result?.entities ?? result
  const out = {}
  if (Array.isArray(source)) {
    for (const item of source) {
      const k = item?.label ?? item?.type ?? item?.entity ?? item?.key
      const v = item?.value ?? item?.text ?? item?.word
      if (k != null && v != null && out[norm(k)] == null) out[norm(k)] = v
    }
  } else if (source && typeof source === 'object') {
    for (const [k, v] of Object.entries(source)) out[norm(k)] = v
  }
  return out
}

const asText = (v) => (Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v).trim())

export function detailsFromResponse(result, previous = emptyDetails()) {
  const flat = flatten(result)
  const next = { ...previous }
  for (const field of FIELDS) {
    const hit = field.aliases.map(norm).find((a) => asText(flat[a]))
    if (hit) next[field.key] = asText(flat[hit])
  }
  return next
}

const digits = (v) => String(v ?? '').replace(/\D/g, '')

export const normaliseOrderId = (v) => String(v ?? '').replace(/\s+/g, '').replace(/^#+/, '')

export function normaliseMobile(v) {
  let d = digits(v)
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}

export function validateDetails(values) {
  const errors = {}
  for (const field of FIELDS) {
    if (!String(values[field.key] ?? '').trim()) errors[field.key] = `${field.label} is required`
  }

  if (!errors.agent_mobile && !/^[6-9]\d{9}$/.test(normaliseMobile(values.agent_mobile))) {
    errors.agent_mobile = 'Enter a valid 10-digit mobile number'
  }

  if (!errors.aadhaar_number && !/^[2-9]\d{11}$/.test(digits(values.aadhaar_number))) {
    errors.aadhaar_number = 'Aadhaar number must be 12 digits'
  }

  if (!errors.app_order_id && !/^[A-Za-z0-9][A-Za-z0-9_/-]{2,39}$/.test(normaliseOrderId(values.app_order_id))) {
    errors.app_order_id = 'Order ID should be 3-40 letters or digits'
  }

  return errors
}

export function cleanDetails(values) {
  return {
    ...Object.fromEntries(FIELDS.map((f) => [f.key, String(values[f.key] ?? '').trim()])),
    agent_mobile: normaliseMobile(values.agent_mobile),
    aadhaar_number: digits(values.aadhaar_number),
    app_order_id: normaliseOrderId(values.app_order_id),
  }
}

import { z } from 'zod';

export const categories = [
  'contact',
  'government_id',
  'financial',
  'location',
  'health',
  'age_or_child',
  'credentials',
  'none',
] as const;
export type Category = (typeof categories)[number];

export const labelSchema = z.object({
  category: z.enum(categories),
  confidence: z.number().min(0).max(1),
  reason: z.string().min(1).max(300),
});

export type Label = z.infer<typeof labelSchema>;
export interface Field {
  name: string;
  type: string;
  model: string;
}

export const normalize = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Rule {
  category: Category;
  pattern: RegExp;
  reason: string;
  confidence: number;
}

const rules: Rule[] = [
  {
    category: 'credentials',
    pattern:
      /^(?:(?:user)?password(?:hash|digest|salt)?|hashedpassword|passphrase|passcode|pwd(?:hash)?|(?:session|auth|refresh|access|reset|verification|bearer)(?:token|hash)|apikey|clientsecret|secretkey|privatekey|onetimepassword|otp|pin(?:hash)?)$/,
    reason: 'Credential or credential derivative name.',
    confidence: 0.98,
  },
  {
    category: 'government_id',
    pattern:
      /^(?:pan(?:number|id|card)?|(?:aadhaar|aadhar)(?:number|id|card)?|passport(?:number|id)?|ssn|(?:national|government|tax|voter)id|drivinglicen[cs]e(?:number)?)$/,
    reason: 'Government identifier name.',
    confidence: 0.97,
  },
  {
    category: 'financial',
    pattern:
      /^(?:(?:bank|routing)account(?:number|id)?|bankroutingnumber|accountnumber|ifsc(?:code)?|iban|bic|(?:credit|debit)card(?:number|last4|cvv)?|card(?:number|last4|cvv)|cvv|upi(?:id|handle)?|salary|income|credit(?:score|limit)|bankbalance)$/,
    reason: 'Financial account or payment detail name.',
    confidence: 0.94,
  },
  {
    category: 'health',
    pattern:
      /^(?:medical(?:record(?:id)?|history|condition|id)|health(?:condition|record|data)|diagnosis|bloodtype|medications?|prescriptions?|allerg(?:y|ies)|disability|patient(?:id|number)|geneticdata|biometricdata)$/,
    reason: 'Health-related identifier or attribute name.',
    confidence: 0.94,
  },
  {
    category: 'age_or_child',
    pattern:
      /^(?:dob|dateofbirth|birthdate|birthday|birthyear|age|userage|childage|isminor|ischild)$/,
    reason: 'Age or date-of-birth attribute name.',
    confidence: 0.98,
  },
  {
    category: 'location',
    pattern:
      /^(?:ip|ipaddress|ipv[46]|clientip|remoteip|latitude|longitude|lat|lng|lon|latlng|geolocation|gps(?:location|coordinates)?|coordinates|zipcode|postalcode|pincode|city|country|state|region)$/,
    reason: 'Network or geographic location attribute name.',
    confidence: 0.92,
  },
  {
    category: 'contact',
    pattern:
      /^(?:(?:user|customer|contact|billing|shipping|delivery|home|work|street|mailing|primary|alternate|secondary)?(?:email(?:address)?|phone(?:number)?|mobile(?:number)?|address(?:line[12]|[12])?)|line[12]|street|(?:first|last|full|given|family|display|user|customer)name)$/,
    reason: 'Contact or person-name attribute.',
    confidence: 0.94,
  },
];

const ambiguous = new Map<string, Category>([
  ['code', 'none'],
  ['refcode', 'none'],
  ['identifier', 'none'],
  ['number', 'none'],
  ['token', 'credentials'],
  ['secret', 'credentials'],
  ['hash', 'none'],
  ['handle', 'contact'],
  ['account', 'financial'],
  ['balance', 'financial'],
  ['location', 'location'],
  ['gender', 'none'],
  ['value', 'none'],
  ['metadata', 'none'],
  ['details', 'none'],
]);

export function classifyField(field: Field): Label {
  const name = normalize(field.name);
  const type = normalize(field.type);
  if (
    /^(?:id|(?:user|customer|account|profile|address|order|product|item|session|tenant|record)id|uuid|cuid|slug|version|createdat|updatedat)$/.test(
      name,
    )
  ) {
    return {
      category: 'none',
      confidence: 0.96,
      reason:
        'Generic identifier or application metadata; user linkage is tracked separately.',
    };
  }
  if (name === 'name') {
    const person =
      /user|person|client|customer|account|member|patient|profile/i.test(
        field.model,
      );
    return person
      ? {
          category: 'contact',
          confidence: 0.9,
          reason: 'Name field on a person-associated model.',
        }
      : {
          category: 'none',
          confidence: 0.64,
          reason: 'A name can identify a person or a non-person entity.',
        };
  }
  const rule = rules.find((candidate) => candidate.pattern.test(name));
  if (rule) {
    const implausible =
      (name === 'age' && /^(?:boolean|json|bytes)$/.test(type)) ||
      (['email', 'ip', 'ipaddress'].includes(name) &&
        /^(?:int|bigint|float|decimal|boolean)$/.test(type));
    return implausible
      ? {
          category: rule.category,
          confidence: 0.55,
          reason:
            'The identifier matches a personal-data rule but its type is unusual.',
        }
      : {
          category: rule.category,
          confidence: rule.confidence,
          reason: rule.reason,
        };
  }
  const hint = ambiguous.get(name);
  if (hint !== undefined || /^(?:json|object|unknown)$/.test(type)) {
    return {
      category: hint ?? 'none',
      confidence: 0.55,
      reason: 'Identifier or type is ambiguous without more context.',
    };
  }
  return {
    category: 'none',
    confidence: 0.83,
    reason: 'No personal-data name or type pattern matched.',
  };
}

import { describe, expect, it } from 'vitest';
import {
  EMPTY_VALUES,
  emailMatchesHint,
  invitationAcceptance,
  normaliseDigits,
  normaliseOmanPhone,
  passwordProblem,
  pathFields,
  PURPOSES,
  purposeFromSlug,
  PURPOSE_SLUG,
  signUpRequest,
  toArabicDigits,
  validateInvitation,
  validateSignUp,
  type SignUpValues,
} from '../../src/features/onboarding/rules';

const never = () => false;
const WILAYAT = '0192a1b2-c3d4-7e5f-8a6b-000000000201';
const AREA = '0192a1b2-c3d4-7e5f-8a6b-000000000301';

const filled = (overrides: Partial<SignUpValues> = {}): SignUpValues => ({
  ...EMPTY_VALUES,
  first_name: ' Sample ',
  last_name: 'Person',
  phone: '9123 4567',
  email: ' Sample.Person@Example.TEST ',
  password: 'Harbour2026',
  retype: 'Harbour2026',
  consent: true,
  ...overrides,
});

describe('purposes and slugs', () => {
  it('has the six SignUpPurpose values in the mobile order, each with a slug that maps back', () => {
    expect(PURPOSES).toEqual([
      'user_to_shop',
      'real_estate_agent',
      'construction_company',
      'development_company',
      'architecture_firm',
      'interior_exterior_design',
    ]);
    for (const purpose of PURPOSES) expect(purposeFromSlug(PURPOSE_SLUG[purpose])).toBe(purpose);
    expect(purposeFromSlug('admin')).toBeNull();
    expect(purposeFromSlug('constructor')).toBeNull();
  });

  it('names the extra fields of each path', () => {
    expect(pathFields('user_to_shop')).toEqual({ agency: false, company: false, addressRequired: false, serviceType: false });
    expect(pathFields('real_estate_agent')).toEqual({ agency: true, company: false, addressRequired: false, serviceType: false });
    expect(pathFields('construction_company')).toEqual({ agency: false, company: true, addressRequired: false, serviceType: false });
    expect(pathFields('development_company')).toEqual({ agency: false, company: true, addressRequired: false, serviceType: false });
    expect(pathFields('architecture_firm')).toEqual({ agency: false, company: true, addressRequired: true, serviceType: false });
    expect(pathFields('interior_exterior_design')).toEqual({ agency: false, company: true, addressRequired: false, serviceType: true });
  });
});

describe('digits and phone', () => {
  it('reads Arabic-Indic and Eastern Arabic-Indic digits as ASCII, and shows ASCII as Arabic-Indic', () => {
    expect(normaliseDigits('٩١٢٣٤٥٦٧')).toBe('91234567');
    expect(normaliseDigits('۹۱۲۳')).toBe('9123');
    expect(toArabicDigits('2026')).toBe('٢٠٢٦');
  });

  it('accepts the Omani mobile formats in either digit set and returns E.164', () => {
    for (const input of ['91234567', '+968 9123 4567', '00968 91234567', '968-9123-4567', '(7123) 4567', '٩١٢٣٤٥٦٧', '+٩٦٨٧١٢٣٤٥٦٧']) {
      expect(normaliseOmanPhone(input), input).toMatch(/^\+968[79]\d{7}$/);
    }
    for (const input of ['81234567', '9123456', '912345678', '+971501234567', '', 'phone']) {
      expect(normaliseOmanPhone(input), input).toBeNull();
    }
  });
});

describe('password rules (as mobile: first failing rule wins)', () => {
  it('needs 8 characters, a capital letter and a number', () => {
    expect(passwordProblem('Short1', never)).toBe('passwordTooShort');
    expect(passwordProblem('lowercase1', never)).toBe('passwordNeedsUppercase');
    expect(passwordProblem('NoNumbersHere', never)).toBe('passwordNeedsNumber');
    expect(passwordProblem('Harbour2026', never)).toBeNull();
  });

  it('refuses a common password after the other rules', () => {
    const common = (password: string) => password.toLowerCase() === 'password1';
    expect(passwordProblem('Password1', common)).toBe('passwordTooCommon');
    expect(passwordProblem('pass', common)).toBe('passwordTooShort');
  });
});

describe('validateSignUp per path', () => {
  it('user_to_shop: the shared fields only; a valid form has no errors', () => {
    expect(validateSignUp('user_to_shop', filled(), never)).toEqual({});
  });

  it('reports every shared field that is wrong', () => {
    const errors = validateSignUp(
      'user_to_shop',
      filled({ first_name: ' ', last_name: 'x'.repeat(61), phone: '123', email: 'nope', password: 'Harbour2026', retype: 'Other2026', consent: false }),
      never,
    );
    expect(errors).toEqual({
      first_name: 'nameRequired',
      last_name: 'nameTooLong',
      phone: 'phoneInvalid',
      email: 'emailInvalid',
      retype: 'passwordMismatch',
      consent: 'consentRequired',
    });
    expect(validateSignUp('user_to_shop', filled({ first_name: 'A\u0007B' }), never)).toEqual({ first_name: 'nameInvalid' });
  });

  it('real_estate_agent: the agency name is required, 2 to 120 characters', () => {
    expect(validateSignUp('real_estate_agent', filled(), never)).toEqual({ agency_name: 'agencyNameRequired' });
    expect(validateSignUp('real_estate_agent', filled({ agency_name: 'A' }), never)).toEqual({ agency_name: 'orgNameLength' });
    expect(validateSignUp('real_estate_agent', filled({ agency_name: 'Coastal Homes' }), never)).toEqual({});
  });

  it('construction and development: company name required; address optional until started; CR and licence optional', () => {
    for (const purpose of ['construction_company', 'development_company'] as const) {
      expect(validateSignUp(purpose, filled(), never)).toEqual({ 'organization.name': 'companyNameRequired' });
      expect(validateSignUp(purpose, filled({ company_name: 'Sample Builders' }), never)).toEqual({});
      expect(validateSignUp(purpose, filled({ company_name: 'Sample Builders', address_line: 'Way 1' }), never)).toEqual({
        'organization.address.wilayat_id': 'wilayatRequired',
      });
      expect(validateSignUp(purpose, filled({ company_name: 'Sample Builders', cr_number: '12', licence_number: '#' }), never)).toEqual({
        'organization.cr_number': 'crNumber',
        'organization.licence_number': 'licenceNumber',
      });
    }
  });

  it('architecture_firm: the address (wilayat and line) is required', () => {
    expect(validateSignUp('architecture_firm', filled({ company_name: 'Sample Studio' }), never)).toEqual({
      'organization.address.wilayat_id': 'wilayatRequired',
      'organization.address.address_line': 'addressLineRequired',
    });
    expect(
      validateSignUp('architecture_firm', filled({ company_name: 'Sample Studio', wilayat_id: WILAYAT, address_line: 'x'.repeat(201) }), never),
    ).toEqual({ 'organization.address.address_line': 'addressLineTooLong' });
  });

  it('interior_exterior_design: the service type is required', () => {
    expect(validateSignUp('interior_exterior_design', filled({ company_name: 'Sample Design' }), never)).toEqual({ service_type: 'serviceTypeRequired' });
    expect(validateSignUp('interior_exterior_design', filled({ company_name: 'Sample Design', service_type: 'both' }), never)).toEqual({});
  });

  it('checks the password against the common list', () => {
    expect(validateSignUp('user_to_shop', filled(), (password) => password === 'Harbour2026')).toEqual({ password: 'passwordTooCommon' });
  });
});

describe('signUpRequest', () => {
  it('sends only the purpose fields, trimmed, E.164 phone, consent versions and the locale; never email or password', () => {
    const body = signUpRequest('user_to_shop', filled(), 'ar');
    expect(body).toEqual({
      purpose: 'user_to_shop',
      first_name: 'Sample',
      last_name: 'Person',
      phone: '+96891234567',
      consent: { terms_version: '0.1', privacy_version: '0.1' },
      locale: 'ar',
    });
    expect(JSON.stringify(body)).not.toMatch(/example|Harbour/i);
  });

  it('agent: agency_name; company paths: organization with optional parts left out', () => {
    expect(signUpRequest('real_estate_agent', filled({ agency_name: ' Coastal Homes ' }), 'en')).toMatchObject({ agency_name: 'Coastal Homes' });
    const construction = signUpRequest('construction_company', filled({ company_name: 'Sample Builders', cr_number: '١٢٣٤٥' }), 'en');
    expect(construction.organization).toEqual({ name: 'Sample Builders', cr_number: '12345' });
    expect(construction).not.toHaveProperty('agency_name');
    expect(construction).not.toHaveProperty('service_type');
  });

  it('architecture: the address with area when chosen; design: the service type', () => {
    const architecture = signUpRequest(
      'architecture_firm',
      filled({ company_name: 'Sample Studio', governorate_id: 'g', wilayat_id: WILAYAT, area_id: AREA, address_line: ' Way 1 ', licence_number: 'AB-12/3' }),
      'en',
    );
    expect(architecture.organization).toEqual({
      name: 'Sample Studio',
      address: { address_line: 'Way 1', wilayat_id: WILAYAT, area_id: AREA },
      licence_number: 'AB-12/3',
    });
    const design = signUpRequest('interior_exterior_design', filled({ company_name: 'Sample Design', service_type: 'interior' }), 'en');
    expect(design).toMatchObject({ service_type: 'interior', organization: { name: 'Sample Design' } });
  });
});

describe('invitations', () => {
  it('the email must match the hint: first character and the whole domain', () => {
    expect(emailMatchesHint('sample@example.test', 's***@example.test')).toBe(true);
    expect(emailMatchesHint(' Sample@Example.TEST ', 's***@example.test')).toBe(true);
    expect(emailMatchesHint('other@example.test', 's***@example.test')).toBe(false);
    expect(emailMatchesHint('sample@sub.example.test', 's***@example.test')).toBe(false);
    // A hint in another shape is left to the API, as on mobile.
    expect(emailMatchesHint('anyone@example.test', 'hidden')).toBe(true);
  });

  it('validates the shared fields, the hint and the optional company details', () => {
    const values = filled({ email: 'sample@example.test' });
    expect(validateInvitation(values, never, 's***@example.test')).toEqual({});
    expect(validateInvitation(values, never, 'x***@example.test')).toEqual({ email: 'emailMismatch' });
    expect(validateInvitation({ ...values, address_line: 'Way 1' }, never, 's***@example.test')).toEqual({
      'organization.address.wilayat_id': 'wilayatRequired',
    });
  });

  it('builds the acceptance body without email, password or company name', () => {
    expect(invitationAcceptance(filled({ cr_number: '12345' }), 'en')).toEqual({
      first_name: 'Sample',
      last_name: 'Person',
      phone: '+96891234567',
      consent: { terms_version: '0.1', privacy_version: '0.1' },
      locale: 'en',
      organization: { cr_number: '12345' },
    });
    expect(invitationAcceptance(filled(), 'en')).not.toHaveProperty('organization');
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import {
  INSTITUTION_TYPES,
  Institution,
  VERIFICATION_STATUSES,
} from '../src/models/institution.model';
import { USER_ROLES, User } from '../src/models/user.model';

function createValidInstitutionInput() {
  return {
    name: '  Hope Care Home  ',
    institutionType: 'ORPHANAGE' as const,
    description: '  Residential care home for children.  ',
    contactEmail: '  Contact@HopeHome.ORG  ',
    contactPhone: '  +91-9876543210  ',
    address: {
      street: '  12 MG Road  ',
      city: '  Bengaluru  ',
      state: '  Karnataka  ',
      postalCode: '  560001  ',
    },
    location: {
      area: '  Indiranagar  ',
      latitude: 12.9716,
      longitude: 77.5946,
    },
  };
}

test('User schema enforces required fields (phone optional for public signup)', () => {
  const user = new User({});
  const error = user.validateSync();

  assert.ok(error, 'Expected validation error for empty User');
  assert.ok(error.errors.name, 'name should be required');
  assert.ok(error.errors.email, 'email should be required');
  assert.equal(error.errors.phone, undefined, 'phone should be optional');
  assert.ok(error.errors.passwordHash, 'passwordHash should be required');
  assert.ok(error.errors.role, 'role should be required');
});

test('User schema validates all approved roles and rejects invalid role', () => {
  const expectedRoles = [
    'DONOR',
    'INSTITUTION_REPRESENTATIVE',
    'RESTAURANT_REPRESENTATIVE',
    'COMMUNITY_REPRESENTATIVE',
    'ADMIN',
    'VERIFICATION_OFFICER',
  ];
  assert.deepEqual([...USER_ROLES], expectedRoles);

  for (const role of expectedRoles) {
    const user = new User({
      name: 'Test User',
      email: 'test@example.com',
      phone: '9876543210',
      passwordHash: '$2a$10$hashedvalue',
      role,
    });
    assert.equal(user.validateSync(), undefined, `Role ${role} should be valid`);
  }

  const invalidUser = new User({
    name: 'Test User',
    email: 'test@example.com',
    phone: '9876543210',
    passwordHash: '$2a$10$hashedvalue',
    role: 'SUPERUSER',
  });
  const error = invalidUser.validateSync();
  assert.ok(error?.errors.role, 'Invalid role should fail validation');
});

test('User schema trims fields, normalizes email to lowercase, and sets defaults/timestamps', () => {
  const user = new User({
    name: '  Asha Rao  ',
    email: '  Asha.Rao@Example.COM  ',
    phone: '  +91-9988776655  ',
    passwordHash: '$2a$10$hashedvalue',
    role: 'DONOR',
  });

  assert.equal(user.validateSync(), undefined);
  assert.equal(user.name, 'Asha Rao');
  assert.equal(user.email, 'asha.rao@example.com');
  assert.equal(user.phone, '+91-9988776655');
  assert.equal(user.authProvider, 'LOCAL');
  assert.equal(user.isActive, true);
  assert.equal(User.schema.get('timestamps'), true);
  assert.ok(User.schema.path('createdAt'), 'createdAt path should exist');
  assert.ok(User.schema.path('updatedAt'), 'updatedAt path should exist');
});

test('User schema configures unique MongoDB index on email and partial unique index on googleId', () => {
  const indexes = User.schema.indexes();
  const emailIndex = indexes.find(
    ([fields, options]) => fields.email === 1 && options?.unique === true
  );
  assert.ok(emailIndex, 'Unique index on email should be configured');

  const googleIdIndex = indexes.find(
    ([fields, options]) =>
      fields.googleId === 1 &&
      options?.unique === true &&
      typeof options?.partialFilterExpression === 'object'
  );
  assert.ok(googleIdIndex, 'Partial unique index on googleId should be configured');
});

test('User schema allows GOOGLE users without passwordHash and requires googleId', () => {
  const validGoogleUser = new User({
    name: 'Google User',
    email: 'google.user@example.com',
    phone: '9876543210',
    authProvider: 'GOOGLE',
    googleId: 'google-sub-123456',
    role: 'DONOR',
  });
  assert.equal(validGoogleUser.validateSync(), undefined);

  const missingGoogleIdUser = new User({
    name: 'Google User',
    email: 'google.user@example.com',
    phone: '9876543210',
    authProvider: 'GOOGLE',
    role: 'DONOR',
  });
  const err = missingGoogleIdUser.validateSync();
  assert.ok(err?.errors.googleId, 'googleId should be required for GOOGLE accounts');
});

test('User schema hides passwordHash via select:false and strips it on serialization', () => {
  const passwordPath = User.schema.path('passwordHash');
  assert.equal(passwordPath.options.select, false);

  const user = new User({
    name: 'Asha Rao',
    email: 'asha@example.com',
    phone: '9988776655',
    passwordHash: '$2a$10$supersecrethashvalue',
    role: 'DONOR',
  });

  // Even when passwordHash is present on the document (e.g., explicitly selected),
  // JSON and object serialization must exclude it.
  assert.equal(user.passwordHash, '$2a$10$supersecrethashvalue');
  const jsonOutput = user.toJSON() as unknown as Record<string, unknown>;
  const objectOutput = user.toObject() as unknown as Record<string, unknown>;
  const stringifiedOutput = JSON.parse(JSON.stringify(user)) as Record<string, unknown>;

  assert.equal('passwordHash' in jsonOutput, false);
  assert.equal('passwordHash' in objectOutput, false);
  assert.equal('passwordHash' in stringifiedOutput, false);
});

test('Institution schema enforces required fields and nested address/location validation', () => {
  const empty = new Institution({});
  const emptyErr = empty.validateSync();

  assert.ok(emptyErr, 'Expected validation error for empty Institution');
  assert.ok(emptyErr.errors.name, 'name should be required');
  assert.ok(emptyErr.errors.institutionType, 'institutionType should be required');
  assert.ok(emptyErr.errors.description, 'description should be required');
  assert.ok(emptyErr.errors.contactEmail, 'contactEmail should be required');
  assert.ok(emptyErr.errors.contactPhone, 'contactPhone should be required');
  assert.ok(emptyErr.errors.address, 'address should be required');
  assert.ok(emptyErr.errors.location, 'location should be required');

  const badCoords = new Institution({
    ...createValidInstitutionInput(),
    location: { area: 'Center', latitude: 95, longitude: 190 },
  });
  const coordErr = badCoords.validateSync();
  assert.ok(coordErr?.errors['location.latitude'], 'Invalid latitude should fail validation');
  assert.ok(coordErr?.errors['location.longitude'], 'Invalid longitude should fail validation');
});

test('Institution schema validates institutionType and verificationStatus enums', () => {
  assert.deepEqual([...INSTITUTION_TYPES], ['ORPHANAGE', 'OLD_AGE_HOME']);
  assert.deepEqual(
    [...VERIFICATION_STATUSES],
    ['NOT_SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED']
  );

  for (const institutionType of INSTITUTION_TYPES) {
    for (const verificationStatus of VERIFICATION_STATUSES) {
      const inst = new Institution({
        ...createValidInstitutionInput(),
        institutionType,
        verificationStatus,
      });
      assert.equal(
        inst.validateSync(),
        undefined,
        `(${institutionType}, ${verificationStatus}) should be valid`
      );
    }
  }

  const invalidType = new Institution({
    ...createValidInstitutionInput(),
    institutionType: 'SCHOOL',
  });
  assert.ok(invalidType.validateSync()?.errors.institutionType);

  const invalidStatus = new Institution({
    ...createValidInstitutionInput(),
    verificationStatus: 'VERIFIED',
  });
  assert.ok(invalidStatus.validateSync()?.errors.verificationStatus);
});

test('Institution schema normalizes strings, sets defaults/timestamps, and references User representatives', () => {
  const rep1 = new Types.ObjectId();
  const rep2 = new Types.ObjectId();

  const defaultInst = new Institution(createValidInstitutionInput());
  assert.equal(defaultInst.validateSync(), undefined);
  assert.equal(defaultInst.name, 'Hope Care Home');
  assert.equal(defaultInst.description, 'Residential care home for children.');
  assert.equal(defaultInst.contactEmail, 'contact@hopehome.org');
  assert.equal(defaultInst.contactPhone, '+91-9876543210');
  assert.equal(defaultInst.address.street, '12 MG Road');
  assert.equal(defaultInst.address.city, 'Bengaluru');
  assert.equal(defaultInst.address.state, 'Karnataka');
  assert.equal(defaultInst.address.postalCode, '560001');
  assert.equal(defaultInst.address.country, 'India');
  assert.equal(defaultInst.location.area, 'Indiranagar');
  assert.equal(defaultInst.verificationStatus, 'NOT_SUBMITTED');
  assert.equal(defaultInst.isActive, true);
  assert.deepEqual(defaultInst.representatives, []);
  assert.equal(Institution.schema.get('timestamps'), true);
  assert.ok(Institution.schema.path('createdAt'), 'createdAt path should exist');
  assert.ok(Institution.schema.path('updatedAt'), 'updatedAt path should exist');

  const multiRepInst = new Institution({
    ...createValidInstitutionInput(),
    representatives: [rep1, rep2],
  });
  assert.equal(multiRepInst.validateSync(), undefined);
  assert.equal(multiRepInst.representatives.length, 2);

  const repsPath = Institution.schema.path('representatives') as unknown as {
    caster?: { instance?: string; options?: { ref?: string } };
  };
  assert.equal(repsPath.caster?.instance, 'ObjectId');
  assert.equal(repsPath.caster?.options?.ref, 'User');
});

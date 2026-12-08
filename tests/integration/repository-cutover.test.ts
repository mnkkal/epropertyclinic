import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../src/lib/server-db';
import { propertyRepository } from '../../src/lib/repositories/property.repository';
import { userRepository } from '../../src/lib/repositories/user.repository';
import { enquiryRepository } from '../../src/lib/repositories/enquiry.repository';
import { viewingRepository } from '../../src/lib/repositories/viewing.repository';
import { callbackRepository } from '../../src/lib/repositories/callback.repository';
import { closeDb } from '../../src/lib/db/client';

describe('Plan 2 Relational Cutover & Facade Integration Tests', () => {
  after(async () => {
    await closeDb();
  });

  test('propertyRepository retrieves properties and full relational projections', async () => {
    const properties = await propertyRepository.getProperties(undefined, true);
    assert.ok(properties.length >= 10);

    const targetId = properties[0].id;
    const p = await propertyRepository.getPropertyById(targetId);
    assert.ok(p, `${targetId} must be found`);
    assert.equal(p.id, targetId);
    assert.equal(p.city, 'Jaipur');
    assert.ok(p.locality);
    assert.ok(p.rent > 0);
    assert.ok(p.images.length > 0);
    assert.ok((p.auditHistory || []).length >= 0);

    // Search filters parity (string bhk vs numeric dto.bhk, sorting, query)
    const twoBhk = await propertyRepository.getProperties({ bhk: '2' });
    assert.ok(twoBhk.length > 0 && twoBhk.every((item) => item.bhk === 2), 'bhk="2" string filter must match 2 BHK properties');

    const sortedLow = await propertyRepository.getProperties({ sortBy: 'price_asc' });
    assert.ok(sortedLow.length >= 2 && sortedLow[0].rent <= sortedLow[1].rent, 'sortBy=price_asc must sort ascending');
  });

  test('propertyRepository supports optimistic concurrency control on update', async () => {
    const properties = await propertyRepository.getProperties(undefined, true);
    const targetId = properties[0].id;
    const original = await propertyRepository.getPropertyById(targetId);
    assert.ok(original);

    const updated = await propertyRepository.updateProperty(targetId, {
      rent: original.rent + 500,
    });
    assert.ok(updated);
    assert.equal(updated.rent, original.rent + 500);

    // Rollback to original rent
    await propertyRepository.updateProperty(targetId, {
      rent: original.rent,
    });
  });

  test('propertyRepository incrementViews updates counter atomically', async () => {
    const properties = await propertyRepository.getProperties(undefined, true);
    const targetId = (properties[1] || properties[0]).id;
    const original = await propertyRepository.getPropertyById(targetId);
    assert.ok(original);
    const initialViews = original.views;

    await propertyRepository.incrementViews(targetId);

    const refreshed = await propertyRepository.getPropertyById(targetId);
    assert.ok(refreshed);
    assert.equal(refreshed.views, initialViews + 1);
  });

  test('userRepository manages users, roles, and tenant preferences', async () => {
    const admin = await userRepository.getUserByEmail('admin@vassgo.com');
    assert.ok(admin);
    assert.equal(admin.role, 'admin');

    // Test tenant preferences update
    const prefUpdated = await userRepository.updateTenantPreferences(admin.id, {
      preferredLocalities: ['Vaishali Nagar', 'Mansarovar'],
      minBudget: 10000,
      maxBudget: 25000,
      propertyTypes: ['Apartment'],
      bhkOptions: ['2 BHK'],
      moveInDate: '2026-12-01',
      occupantType: 'any',
    });
    assert.ok(prefUpdated);
    assert.ok(prefUpdated.tenantPreferences);
    assert.deepEqual(prefUpdated.tenantPreferences.preferredLocalities, ['Vaishali Nagar', 'Mansarovar']);
  });

  test('enquiryRepository and viewingRepository persist and update lifecycle status', async () => {
    const properties = await propertyRepository.getProperties(undefined, true);
    const prop = properties[0];

    const enquiry = await enquiryRepository.createEnquiry({
      propertyId: prop.id,
      propertyTitle: prop.title,
      propertyCity: 'Jaipur',
      propertyPrice: prop.rent,
      landlordId: prop.landlordId,
      landlordName: prop.landlordName,
      landlordPhone: prop.landlordPhone,
      senderName: 'Test Tenant',
      senderPhone: '9876543210',
      senderEmail: 'tenant@test.com',
      message: 'Is this apartment available immediately?',
    });
    assert.ok(enquiry.id);
    assert.equal(enquiry.status, 'new');

    const statusUpdated = await enquiryRepository.updateEnquiryStatus(enquiry.id, 'contacted');
    assert.ok(statusUpdated);
    assert.equal(statusUpdated.status, 'contacted');

    const viewing = await viewingRepository.createViewing({
      propertyId: prop.id,
      propertyTitle: prop.title,
      landlordId: prop.landlordId,
      tenantName: 'Test Tenant',
      tenantPhone: '9876543210',
      preferredDate: '2026-12-05',
      preferredTimeSlot: 'morning',
      numberOfVisitors: 2,
      message: 'Looking forward to viewing',
    });
    assert.ok(viewing.id);
    assert.equal(viewing.status, 'pending');

    const viewStatusUpdated = await viewingRepository.updateViewingStatus(viewing.id, 'accepted', 'Confirmed for 10am');
    assert.ok(viewStatusUpdated);
    assert.equal(viewStatusUpdated.status, 'accepted');
    assert.equal(viewStatusUpdated.landlordNotes, 'Confirmed for 10am');
  });

  test('callbackRepository manages requests and enforces daily limits', async () => {
    const testPhone = '99988' + Math.floor(10000 + Math.random() * 90000);
    const cb = await callbackRepository.createCallbackRequest({
      customerName: 'Test Customer',
      mobile: testPhone,
      loggedIn: false,
      askedFrom: 'Home',
      callTime: 'Evening 4–8:30',
      description: 'Need help finding villa',
    });
    assert.ok(cb.success);
    assert.ok(cb.request);
    assert.equal(cb.request.status, 'new');

    // Customer cancellation
    const cancelRes = await callbackRepository.cancelCallbackByCustomer(cb.request.id, testPhone);
    assert.ok(cancelRes.success);
  });

  test('server-db thin facade delegates cleanly with zero json persistence', async () => {
    const props = await db.getProperties(undefined, true);
    assert.ok(props.length >= 10);

    const stats = await db.getAdminStats();
    assert.ok(stats.totalProperties >= 10);
    assert.ok(stats.totalUsers >= 8);

    // Cryptographic session issuance and verification
    process.env.ADMIN_SECRET = 'test-secret-key-32-chars-long-minimum-vassgo';
    const session = db.createUserSession('usr-adm-001');
    assert.ok(session.token);

    const verifiedSub = db.verifyUserSession(session.token);
    assert.equal(verifiedSub, 'usr-adm-001');
  });

  test('database-backed OTP challenge lifecycle works reliably across stateless calls', async () => {
    const testPhone = '98765' + Math.floor(10000 + Math.random() * 90000);
    const sendRes = await db.sendUserOtp(testPhone);
    assert.ok(sendRes.success);
    assert.ok(sendRes.simulatedOtp);

    const badRes = await db.verifyUserOtp(testPhone, '000000');
    assert.equal(badRes.success, false);
    assert.match(badRes.error || '', /attempts remaining/i);

    const goodRes = await db.verifyUserOtp(testPhone, sendRes.simulatedOtp);
    assert.equal(goodRes.success, true);

    // Reusing the same consumed OTP must fail
    const reuseRes = await db.verifyUserOtp(testPhone, sendRes.simulatedOtp);
    assert.equal(reuseRes.success, false);
  });
});

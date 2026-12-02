package com.example.rental_management.billing.repository;

import com.example.rental_management.billing.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    /** All payments for a given rent charge, ordered by payment date. */
    List<Payment> findByRentChargeIdOrderByPaymentDateAsc(Long rentChargeId);

    Optional<Payment> findByRentChargeIdAndIdempotencyKey(Long rentChargeId, String idempotencyKey);

    Optional<Payment> findByGatewayOrderId(String gatewayOrderId);

    Optional<Payment> findByGatewayPaymentId(String gatewayPaymentId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE pr.owner.id = :ownerId
          AND p.gatewayProvider = 'RAZORPAY'
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.PENDING
        ORDER BY p.createdAt DESC
    """)
    List<Payment> findPendingRazorpayByOwner(@Param("ownerId") Long ownerId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        JOIN PropertyManager pm ON pm.property = pr
        WHERE pm.id.managerId = :managerId
          AND p.gatewayProvider = 'RAZORPAY'
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.PENDING
        ORDER BY p.createdAt DESC
    """)
    List<Payment> findPendingRazorpayByManager(@Param("managerId") Long managerId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE l.id = :leaseId
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findByLeaseIdOrderByPaymentDateDesc(@Param("leaseId") Long leaseId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE t.id = :tenantId
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findAllByTenant(@Param("tenantId") Long tenantId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE pr.owner.id = :ownerId
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findAllByOwner(@Param("ownerId") Long ownerId);

    @Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        JOIN PropertyManager pm ON pm.property = pr
        WHERE pm.id.managerId = :managerId
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findAllByManager(@Param("managerId") Long managerId);

    /** Sum of all completed payments for a charge (used for balance check). */
    @org.springframework.data.jpa.repository.Query("""
        SELECT COALESCE(SUM(p.amount), 0)
        FROM Payment p
        WHERE p.rentCharge.id = :rentChargeId
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.COMPLETED
    """)
    java.math.BigDecimal sumCompletedByRentChargeId(
            @org.springframework.data.repository.query.Param("rentChargeId") Long rentChargeId);

    @org.springframework.data.jpa.repository.Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE pr.owner.id = :ownerId
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.COMPLETED
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findCompletedByOwner(
            @org.springframework.data.repository.query.Param("ownerId") Long ownerId);

    @org.springframework.data.jpa.repository.Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        JOIN PropertyManager pm ON pm.property = pr
        WHERE pm.id.managerId = :managerId
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.COMPLETED
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findCompletedByManager(
            @org.springframework.data.repository.query.Param("managerId") Long managerId);

    @org.springframework.data.jpa.repository.Query("""
        SELECT p FROM Payment p
        JOIN FETCH p.rentCharge rc
        JOIN FETCH rc.lease l
        JOIN FETCH l.unit u
        JOIN FETCH u.property pr
        JOIN FETCH l.tenant t
        WHERE t.id = :tenantId
          AND p.status = com.example.rental_management.billing.entity.PaymentStatus.COMPLETED
        ORDER BY p.paymentDate DESC, p.id DESC
    """)
    List<Payment> findCompletedByTenant(
            @org.springframework.data.repository.query.Param("tenantId") Long tenantId);
}

<?php
// api/mailer.php
require_once __DIR__ . '/phpmailer/src/Exception.php';
require_once __DIR__ . '/phpmailer/src/PHPMailer.php';
require_once __DIR__ . '/phpmailer/src/SMTP.php';

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

/**
 * Helper function to send an email using PHPMailer
 */
function sendEmail($to, $subject, $body, $isHtml = true) {
    $mail = new PHPMailer(true);

    try {
        // Disable debug output — any non-JSON output breaks the API response
        $mail->SMTPDebug = 0;

        // Server settings
        $mail->isSMTP();
        $mail->Host       = getenv('SMTP_HOST') ?: ($_ENV['SMTP_HOST'] ?? 'smtp.gmail.com');
        $mail->SMTPAuth   = true;
        $mail->Username   = getenv('SMTP_USER') ?: ($_ENV['SMTP_USER'] ?? '');
        $mail->Password   = getenv('SMTP_PASS') ?: ($_ENV['SMTP_PASS'] ?? '');
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        $port = getenv('SMTP_PORT') ?: ($_ENV['SMTP_PORT'] ?? 587);
        $mail->Port       = (int) $port;

        // Allow self-signed certs (needed on some local XAMPP setups)
        $mail->SMTPOptions = [
            'ssl' => [
                'verify_peer'       => false,
                'verify_peer_name'  => false,
                'allow_self_signed' => true,
            ],
        ];

        // Recipients
        // Gmail requires From address to match the authenticated SMTP username
        $fromName = getenv('SMTP_FROM_NAME') ?: ($_ENV['SMTP_FROM_NAME'] ?? 'CutVault');
        $smtpUser = $mail->Username;
        $mail->setFrom($smtpUser, $fromName);
        $mail->addAddress($to);

        // Content
        $mail->isHTML($isHtml);
        $mail->Subject = $subject;
        $mail->Body    = $body;

        $altBody = strip_tags(str_replace(['<br>', '<br/>', '<br />'], "\n", $body));
        $mail->AltBody = $altBody;

        return $mail->send();
    } catch (Exception $e) {
        $errInfo = $mail->ErrorInfo ?: $e->getMessage();
        error_log("Message could not be sent. Mailer Error: {$errInfo}");
        return false;
    }
}

/**
 * Send password reset email
 */
function sendPasswordResetEmail($toEmail, $resetLink) {
    $subject = 'Reset Your Password - CutVault';
    $body = "
        <h2>Password Reset Request</h2>
        <p>We received a request to reset your password. Click the link below to set a new password:</p>
        <p><a href='{$resetLink}' style='padding: 10px 15px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px;'>Reset Password</a></p>
        <p>If you did not request this, you can safely ignore this email.</p>
        <p><br>Thanks,<br>The CutVault Team</p>
    ";
    return sendEmail($toEmail, $subject, $body);
}

/**
 * Send order confirmation email
 */
function sendOrderConfirmationEmail($toEmail, $planName, $amount) {
    $subject = 'Order Confirmation - CutVault';
    $amountFormatted = number_format($amount, 2);
    $body = "
        <div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>
            <h2 style='color: #1e293b;'>Thank You for Your Order!</h2>
            <p>Your subscription to the <strong>{$planName}</strong> plan has been successfully activated.</p>
            <p>Amount Paid: <strong>Rs. {$amountFormatted}</strong></p>
            <p>You can now enjoy all the benefits of your new plan — expanded storage, priority uploads, and more.</p>
            <p>Head over to your <a href='http://localhost:5173' style='color: #3b82f6; text-decoration: none;'>CutVault dashboard</a> to get started.</p>
            <p><br>Thanks for choosing CutVault!</p>
        </div>
    ";
    return sendEmail($toEmail, $subject, $body);
}

/**
 * Send welcome email after signup
 */
function sendWelcomeEmail($toEmail, $username) {
    $subject = 'Welcome to CutVault!';
    $body = "
        <div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>
            <h2 style='color: #1e293b;'>Welcome to CutVault, {$username}! 🎬</h2>
            <p>Your account has been created successfully. You're all set to start organizing your media library.</p>
            <div style='background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;'>
                <p style='margin: 0 0 10px 0; font-weight: bold; color: #334155;'>Here's what you can do:</p>
                <ul style='color: #475569; line-height: 1.8;'>
                    <li>Upload video, audio, and image assets</li>
                    <li>Organize with custom tags and categories</li>
                    <li>Search, filter, and download your files</li>
                    <li>Preview media directly in your browser</li>
                </ul>
            </div>
            <p>You start with <strong>2 GB of free storage</strong>. Need more space? Check out our <a href='http://localhost:5173' style='color: #3b82f6; text-decoration: none;'>Pro plans</a>.</p>
            <p><br>Happy creating!<br>The CutVault Team</p>
        </div>
    ";
    return sendEmail($toEmail, $subject, $body);
}

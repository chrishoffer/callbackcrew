<?php
/*
 * ==========================================================
 *  MISSED MONEY CHECK SETTINGS: the only file you edit.
 *  Replace each [bracketed] value, save, and re-upload.
 * ==========================================================
 */
if (!defined('MMC')) { http_response_code(403); exit; }

return [
    // Where each new lead is emailed.
    'lead_to'    => '[Lead inbox email]',

    // Who the lead email comes from. Use a mailbox on the SAME domain the page
    // lives on (for example check@yourdomain.com, created in SiteGround's
    // Email > Accounts), or mail is likely to land in spam.
    'from_email' => '[From address on this domain]',
    'from_name'  => 'Missed Money Check',

    // Shown on the page (signature, thank-you note, "Questions?" line).
    'your_name'  => '[Your name]',
    'phone'      => '[Phone number]',
    'email'      => '[Email]',

    // Keep a backup copy of every lead in leads/leads.csv (blocked from the web).
    'keep_csv'   => true,
];

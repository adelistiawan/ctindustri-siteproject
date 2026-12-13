<?php
require 'db_connect.php';

$username = 'Hexille';
$password = 'Kamusiapa?25';
$secure_hash = password_hash($password, PASSWORD_DEFAULT);

$stmt = $pdo->prepare("UPDATE users SET password_hash = ? WHERE username = ?");
$stmt->execute([$secure_hash, $username]);

echo "Success! Password hashed securely. Please delete this file now.";
?>
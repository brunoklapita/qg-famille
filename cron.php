<?php
/**
 * Tâche planifiée du QG : rappels d'anniversaire + sauvegarde hebdomadaire.
 * À lancer chaque jour (ex. 8h) par le CRON d'OVH :  php cron.php
 * (Depuis le web, il faut la clé secrète : voir la carte Anniversaires dans le QG.)
 */
$_GET['action'] = 'cron';
$_SERVER['REQUEST_METHOD'] = 'GET';
require __DIR__ . '/api.php';

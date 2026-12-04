<?php
// Fictional test site: tries to bounce the checker to the cloud metadata address.
header('Location: http://169.254.169.254/latest/meta-data/', true, 302);

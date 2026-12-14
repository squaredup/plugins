Monitor [Vertiv Geist Watchdog](https://www.vertiv.com/en-us/products-catalog/monitoring-control-and-management/monitoring/vertiv-geist-environmental-monitors/) environmental monitors: the temperature, humidity, dew point and airflow from the Watchdog and its remote sensors, and the alarms set on it. Each data source connects to one Watchdog.

## Before you start

- Watchdogs sit on private networks, so this data source runs through a [relay agent](https://docs.squaredup.com/features/connect-and-explore/relay-agents) that can reach the Watchdog's web interface (port 80 for HTTP, 443 for HTTPS).
- Check the firmware version, shown at the top of the Watchdog web interface (for example `Watchdog 1000 v3.15.2`). The plugin supports both:
    - **Version 4 or later** (Watchdog 15, 100 and 15100 series, current firmware), through the Geist JSON API.
    - **Version 3 or earlier** (Watchdog 1000, 1200 and 1400 series, legacy firmware), through the Watchdog's `data.xml` page.
- Decide whether to sign in. Neither firmware has API keys; both use a username and password, or none:
    - **Version 3 or earlier:** leave the username blank if the Watchdog has no accounts set up. If its **View-Only** account is turned on (**Config** > **Admin**), use that account.
    - **Version 4 or later:** leave the username blank if the guest user can read data. Otherwise use a local user without admin or control rights. Domain accounts (LDAP, RADIUS, TACACS+) also work on this firmware.

## Configuration

| Field | Description |
| --- | --- |
| **Address** | The Watchdog's host name or IP address, for example `192.0.2.10`. Start it with `https://` to use HTTPS, and add `:port` for a non-standard port. Anything after the host (such as `/data.xml`) is ignored. |
| **Firmware** | Version 4 or later, or version 3 or earlier (see above). This can be changed later by editing the data source. |
| **Username** / **Password** | Optional. Leave blank if the Watchdog allows anonymous reads. |
| **Ignore certificate errors** | Turn on for an HTTPS address with a self-signed certificate, which is how Watchdogs ship. |

To change the **Address** later, delete the data source and add it again. Editing it keeps the old address.

## What gets indexed

| Object | Description |
| --- | --- |
| **Watchdog** | The Watchdog unit: model, firmware, address, MAC address and serial number. |
| **Watchdog Sensor** | The Watchdog's own sensor board and each remote sensor plugged into it, identified by its serial number. |

## Data streams

| Data stream | Description |
| --- | --- |
| **Unit** | The Watchdog's model, firmware, uptime, local time and number of active alarms. |
| **Sensors** | One row per sensor: status, temperature, humidity, dew point and airflow. |
| **Sensor Readings** | One row per reading on every sensor, including analog inputs and any other measurement. |
| **Alarms** | The alarm thresholds set on the Watchdog, and whether each one is tripped. |

## Known limitations

- History isn't available yet: the data streams show current readings only.
- Temperatures use the unit the Watchdog displays (°F or °C).
- On version 4 and later, the **Alarms** data stream shows each alarm's sensor by its serial number.
- On version 3 or earlier, sign-in is assumed to use HTTP Basic authentication.

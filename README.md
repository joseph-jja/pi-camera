# pi-camera
This is some scripts for making a motion detection camera capture system using the raspberry pi, a pir sensor and a camera.  It can also be used to have a streaming pi camera setup

## to install
- install nodejs, 24.x and later
- install ffmpeg for streaming 
- clone this repo 
- create a config.json for the mail (see the other readme for config.json)
- for read only mount filesystem use overlay as that is now part of the pi 

## NOTE: This code was originally taken from pi_videoEMailIntruder.  The email code was cleaned up and made into a module.  

## To switch from read only to read and write you need to use raspi-config and turn off overlay filesystem and reboot 

# you will need to generate ssl keys to do ssl
- openssl req -newkey rsa:2048 -nodes -keyout domain.key -out domain.csr
== pass in you info for -subj "/C=US/ST=New York/L=Brooklyn/O=Example Brooklyn Company/CN=examplebrooklyn.com"

# There is also the capture server program which uses libcamera-vid and libcamera-still or raspi-vid and raspi-still 
- this has dependencies on ffmpeg and gstreamer plugins 
- on raspian you need to sudo apt-get install git nodejs npm gstreamer1.0-plugins-base-apps ffmpeg
- I recommend using nvm for nodejs and then once you have node you can then use nvm install and nvm alias default to set node to latest

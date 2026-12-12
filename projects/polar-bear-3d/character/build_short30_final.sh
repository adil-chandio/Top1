#!/bin/bash
# 30s STYLE-SWITCH SHORT! 6 picked styles × 5.5s + SMOOTH xfade 0.5s!
set -e
FF=/tmp/ffbin/ffmpeg
FT=/tmp/fonts/fonts/Open_Sans/OpenSans-Bold.ttf

# captions on art segments!
$FF -y -i /tmp/solo_shinkai_test.mp4 -vf "drawtext=fontfile=$FT:text='THE ICE AGE ATTACKS.':fontcolor=white:fontsize=58:x=(w-text_w)/2:y=h-360:enable='between(t,0.4,5.3)':shadowcolor=black@0.6:shadowx=3:shadowy=3" -c:v libx264 -crf 14 -pix_fmt yuv420p /tmp/c_shinkai.mp4 2>/dev/null
$FF -y -i /tmp/s_ghibli.mp4 -vf "drawtext=fontfile=$FT:text='BUT THE BEAR HAS A SHIELD.':fontcolor=white:fontsize=52:x=(w-text_w)/2:y=h-360:enable='between(t,0.4,5.3)':shadowcolor=black@0.6:shadowx=3:shadowy=3" -c:v libx264 -crf 14 -pix_fmt yuv420p /tmp/c_ghibli.mp4 2>/dev/null
$FF -y -i /tmp/s_rembrandt.mp4 -vf "drawtext=fontfile=$FT:text='THE BITE NEVER REACHES MUSCLE.':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=h-360:enable='between(t,0.4,5.3)':shadowcolor=black@0.6:shadowx=3:shadowy=3" -c:v libx264 -crf 14 -pix_fmt yuv420p /tmp/c_rembrandt.mp4 2>/dev/null
echo captions-ok

# SMOOTH XFADE CHAIN: stix -> kurz -> shinkai -> ghibli -> rembrandt -> vox (0.5s dissolves!)
$FF -y -i /tmp/s_stix.mp4 -i /tmp/s_kurz.mp4 -i /tmp/c_shinkai.mp4 -i /tmp/c_ghibli.mp4 -i /tmp/c_rembrandt.mp4 -i /tmp/s_vox.mp4 \
 -filter_complex "\
[0:v][1:v]xfade=transition=fade:duration=0.5:offset=5.0[v1];\
[v1][2:v]xfade=transition=dissolve:duration=0.5:offset=10.0[v2];\
[v2][3:v]xfade=transition=fade:duration=0.5:offset=15.0[v3];\
[v3][4:v]xfade=transition=dissolve:duration=0.5:offset=20.0[v4];\
[v4][5:v]xfade=transition=fade:duration=0.5:offset=25.0[vout]" \
 -map "[vout]" -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p /tmp/xfade_video.mp4 2>/dev/null
echo xfade-ok

# mux sound + final encode (9:16 faststart = Drive law!)
$FF -y -i /tmp/xfade_video.mp4 -i /home/user/Top1/exports/audio/short30_sound.wav \
 -map 0:v -map 1:a -c:v libx264 -crf 18 -preset medium -profile:v main -level 3.1 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k -shortest \
 /home/user/Top1/exports/SHORT30-STYLE-SWITCH.mp4 2>/dev/null
$FF -i /home/user/Top1/exports/SHORT30-STYLE-SWITCH.mp4 2>&1 | grep -E "Duration|Video"
$FF -y -i /home/user/Top1/exports/SHORT30-STYLE-SWITCH.mp4 -vf "select='eq(n\,50)+eq(n\,200)+eq(n\,340)+eq(n\,480)+eq(n\,620)+eq(n\,800)',tile=6x1" -frames:v 1 /home/user/Top1/exports/SHORT30-STYLE-frames.jpg 2>/dev/null
echo done

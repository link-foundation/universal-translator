# Stream and file operations of the common library for Perl.
use strict;
use warnings;

sub print_line { my ($text) = @_; print "$text\n"; }

sub write_text { my ($text) = @_; print $text; }

sub write_integer { my ($integer) = @_; print $integer; }

sub end_line { print "\n"; }

use Encode ();

# Convert a character path to the byte string expected by system calls.
# Preserve raw byte literals in older programs compiled without use utf8.
sub ut_path {
    return utf8::is_utf8($_[0]) ? Encode::encode('UTF-8', $_[0]) : $_[0];
}

my $input_ready;
sub prepare_text_streams {
    if (!$input_ready) {
        binmode STDIN, ':raw';
        binmode STDOUT, ':raw:encoding(UTF-8)';
        $input_ready = 1;
    }
}

sub process_arguments {
    my ($include_program) = @_;
    prepare_text_streams();
    my @words = @ARGV;
    unshift @words, $0 if $include_program;
    return [map { Encode::decode('UTF-8', $_) } @words];
}

sub read_character {
    prepare_text_streams();
    my $first = getc STDIN;
    return '' unless defined $first;
    my $lead = ord($first);
    my $extra = $lead < 128 ? 0 : $lead < 224 ? 1 : $lead < 240 ? 2 : 3;
    my $rest = '';
    read(STDIN, $rest, $extra) == $extra or die "Truncated UTF-8 character";
    return Encode::decode('UTF-8', $first . $rest);
}

sub read_line {
    prepare_text_streams();
    my $line = <STDIN>;
    return '' unless defined $line;
    $line =~ s/\r?\n\z//;
    return Encode::decode('UTF-8', $line);
}

sub file_contents {
    my $path = ut_path($_[0]);
    open my $handle, '<:raw', $path or die "$path: $!";
    local $/;
    my $data = <$handle>;
    close $handle or die "$path: $!";
    return $data;
}

sub read_file {
    prepare_text_streams();
    return Encode::decode('UTF-8', file_contents(@_));
}

sub read_file_lines {
    my @lines = split /\r?\n/, read_file(@_), -1;
    pop @lines if @lines && $lines[-1] eq '';
    return \@lines;
}

sub read_file_bytes {
    return [unpack 'C*', file_contents(@_)];
}

sub write_file {
    my ($path, $text) = @_;
    ut_write_contents($path, Encode::encode('UTF-8', $text));
}

sub append_file {
    my ($path, $text) = @_;
    ut_write_contents($path, Encode::encode('UTF-8', $text), '>>:raw');
}

sub write_file_bytes {
    my ($path, $values) = @_;
    die "not a byte" if grep { $_ < 0 || $_ > 255 || int($_) != $_ } @$values;
    ut_write_contents($path, pack('C*', @$values));
}

sub ut_write_contents {
    my ($path, $bytes, $mode) = @_;
    $path = ut_path($path);
    $mode //= '>:raw';
    open my $handle, $mode, $path or die "$path: $!";
    print {$handle} $bytes or die "$path: $!";
    close $handle or die "$path: $!";
}

use Cwd ();

sub is_file { return -f ut_path($_[0]) ? 1 : 0; }
sub is_directory { return -d ut_path($_[0]) ? 1 : 0; }
sub is_symlink { return -l ut_path($_[0]) ? 1 : 0; }

sub list_directory {
    my $path = ut_path($_[0]);
    prepare_text_streams();
    opendir my $dir, $path or die "$path: $!";
    my @names = sort grep { $_ ne '.' && $_ ne '..' } readdir $dir;
    closedir $dir or die "$path: $!";
    return [map { Encode::decode('UTF-8', $_, Encode::FB_CROAK) } @names];
}

sub real_path {
    my $path = ut_path($_[0]);
    prepare_text_streams();
    -e $path or die "$path: $!";
    my $target = Cwd::abs_path($path) // die "$path: $!";
    return Encode::decode('UTF-8', $target, Encode::FB_CROAK);
}

sub file_size {
    my $path = ut_path($_[0]);
    return (-s $path) // die "$path: $!";
}

sub make_directory { -d ut_path($_[0]) || mkdir ut_path($_[0]) or die "$_[0]: $!"; }
sub remove_file { unlink ut_path($_[0]) or die "$_[0]: $!"; }
sub remove_directory { rmdir ut_path($_[0]) or die "$_[0]: $!"; }
sub rename_path { rename ut_path($_[0]), ut_path($_[1]) or die "$_[0]: $!"; }

sub try_truncate_file {
    my ($path, $size) = @_;
    $path = ut_path($path);
    return 0 if $size < 0;
    open my $file, '+<:raw', $path or return 0;
    my $ok = -f $file && $size < -s $file && truncate($file, $size);
    return close($file) && $ok ? 1 : 0;
}

# References preserve identity across calls. Perl's default string sort
# compares code points when keys have been decoded as Unicode.
sub map_create { return {}; }
sub map_set { $_[0]->{$_[1]} = $_[2]; }
sub map_has { return exists $_[0]->{$_[1]}; }
sub map_get {
    die "Missing map key" unless map_has(@_);
    return $_[0]->{$_[1]};
}
sub map_keys { return [sort keys %{$_[0]}]; }
sub map_size { return scalar keys %{$_[0]}; }

sub stack_create { return []; }
sub stack_push { push @{$_[0]}, $_[1]; }
sub stack_size { return scalar @{$_[0]}; }
sub stack_pop {
    die "Empty stack" unless @{$_[0]};
    return pop @{$_[0]};
}
sub stack_peek {
    die "Empty stack" unless @{$_[0]};
    return $_[0]->[-1];
}

sub queue_create { return []; }
sub queue_enqueue { push @{$_[0]}, $_[1]; }
sub queue_size { return scalar @{$_[0]}; }
sub queue_dequeue {
    die "Empty queue" unless @{$_[0]};
    return shift @{$_[0]};
}
sub queue_peek {
    die "Empty queue" unless @{$_[0]};
    return $_[0]->[0];
}

sub thread_start {
    require threads;
    return threads->create($_[0]);
}

sub thread_join {
    my ($thread) = @_;
    my $value = $thread->join();
    die $thread->error() if defined $thread->error();
    return $value;
}

sub tcp_listen {
    require IO::Socket::INET;
    return IO::Socket::INET->new(LocalAddr => $_[0], LocalPort => $_[1],
                                 Proto => 'tcp', Listen => 16) || die "$!";
}

sub tcp_local_port { return $_[0]->sockport(); }
sub tcp_connect {
    require IO::Socket::INET;
    return IO::Socket::INET->new(PeerAddr => $_[0], PeerPort => $_[1],
                                 Proto => 'tcp') || die "$!";
}

sub tcp_accept { return $_[0]->accept() || die "$!"; }
sub tcp_send {
    my ($socket, $text) = @_;
    my $bytes = utf8::is_utf8($text) ? Encode::encode('UTF-8', $text) : $text;
    my $offset = 0;
    while ($offset < length($bytes)) {
        my $n = syswrite($socket, $bytes, length($bytes) - $offset, $offset);
        die "TCP write failed" unless $n;
        $offset += $n;
    }
}

sub tcp_receive {
    my ($socket, $count) = @_;
    die "Negative TCP receive size" if $count < 0;
    my $bytes = '';
    while (length($bytes) < $count) {
        my $n = sysread($socket, $bytes, $count - length($bytes), length($bytes));
        die "Short TCP read" unless $n;
    }
    prepare_text_streams();
    return Encode::decode('UTF-8', $bytes, Encode::FB_CROAK());
}

sub tcp_close { close($_[0]) || die "$!"; }

1;
